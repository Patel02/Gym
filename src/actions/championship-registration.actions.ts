"use server";

import { errorMessage } from "@/lib/utils";
import { readSiteContent } from "@/lib/site-content";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { generateQrDataUrl } from "@/lib/qr-generator";
import { Division, EquipmentType, Gender, MeetStatus, WeightClass } from "@prisma/client";
import { revalidatePath, revalidateTag } from "next/cache";

export interface MeetRegistrationFormInput {
  meetId: string;
  gender: "MALE" | "FEMALE";
  weightClass: string; // e.g. "83 KG"
  division: "OPEN" | "JUNIOR" | "SUB_JUNIOR" | "MASTER_1" | "MASTER_2" | "MASTER_3" | "MASTER_4";
  equipment: "RAW" | "CLASSIC_RAW" | "EQUIPPED";
  bodyweightEstimate?: number;
  squatOpener: number;
  benchOpener: number;
  deadliftOpener: number;
  squatRackPin?: number;
  benchRackPin?: number;
  benchSafetyPin?: number;
  coachName?: string;
  coachPhone?: string;
  antiDopingAccepted: boolean;
  medicalClearanceAccepted: boolean;
  paymentMethod?: string;
  paymentUtr?: string;
}

export interface DigitalMeetTicketPayload {
  registrationId: string;
  ticketCode: string;
  meetId: string;
  meetTitle: string;
  meetDate: string;
  meetVenue: string;
  meetCity: string;
  
  athleteId: string;
  athleteName: string;
  athleteEmail: string;
  athletePhoto: string | null;
  gender: string;
  weightClass: string;
  division: string;
  equipment: string;
  
  lotNumber: number;
  flight: string;
  weighInTime: string;
  liftingTime: string;
  
  squatOpener: number;
  benchOpener: number;
  deadliftOpener: number;
  squatRackPin: number;
  benchRackPin: number;
  
  paymentTxnId: string;
  amountPaid: number;
  status: string;
  qrDataUrl: string;
  verificationUrl: string;
  registeredAt: string;
}

export interface MeetRegistrationDetailsResponse {
  success: boolean;
  error?: string;
  meet?: {
    id: string;
    title: string;
    dates: string;
    city: string;
    venue: string;
    prizePool: string;
    entryFee: string;
    entryFeeNumeric: number;
    status: string;
    daysLeft: number;
    divisions: string[];
    circularUrl?: string;
  };
  currentUser?: {
    id: string;
    name: string | null;
    email: string | null;
    image: string | null;
    role: string;
    gender?: string;
    weightClass?: string;
    activeMembershipCard?: string;
    hasActiveMembership: boolean;
  } | null;
  existingRegistration?: DigitalMeetTicketPayload | null;
}

/**
 * Ensure an event is in Postgres db by copying from federation-events.json if missing
 */
interface SiteEventMetadata {
  id?: string;
  title?: string;
  venue?: string;
  city?: string;
  status?: string;
  entryFee?: string;
  dates?: string;
  prizePool?: string;
  daysLeft?: number;
  divisions?: string[];
  circularUrl?: string;
}

interface SiteEventsContent {
  events?: SiteEventMetadata[];
  announcements?: unknown[];
}

interface RegistrationPaymentMeta {
  ticketCode?: string;
  gender?: string;
  declaredWeightClass?: string;
  lotNumber?: number;
  flight?: string;
  weighInTime?: string;
  liftingTime?: string;
  squatOpener?: number;
  benchOpener?: number;
  deadliftOpener?: number;
  squatRackPin?: number;
  benchRackPin?: number;
  paymentTxnId?: string;
  amountPaid?: number;
  registeredAt?: string;
}

async function ensureEventExistsInDb(meetId: string) {
  let event = await prisma.event.findUnique({ where: { id: meetId } });
  if (!event) {
    try {
      // Read through the CMS store (database first) so admin edits show everywhere.
      const data = await readSiteContent<SiteEventsContent>("events", { events: [], announcements: [] });
      const jsonEvent = data.events?.find((e) => e.id === meetId);

      if (jsonEvent) {
        const numericFee = parseFloat((jsonEvent.entryFee || "0").replace(/[^0-9.]/g, "")) || 2500;
        event = await prisma.event.create({
          data: {
            id: jsonEvent.id ?? meetId,
            title: jsonEvent.title || "Championship Meet",
            date: new Date("2026-07-18"),
            location: `${jsonEvent.venue || "Indoor Arena"}, ${jsonEvent.city || "National"}`,
            status: jsonEvent.status || "REGISTRATION OPEN",
            entryFee: numericFee,
            registrationOpen: new Date(),
            registrationClose: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
            maxAthletes: 150,
            meetDirector: "WPI Association of Gujarat Technical Council",
          },
        });
      }
    } catch (err) {
      console.error("Failed to seed event from JSON:", err);
    }
  }
  return event;
}

/**
 * Parses paymentRef JSON safely to build a DigitalMeetTicketPayload
 */
async function parseRegistrationTicket(
  reg: {
    id: string;
    paymentRef?: string | null;
    division?: string | null;
    equipment?: string | null;
    lotNumber?: number | null;
    status?: string | null;
  },
  user: {
    id: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
    profile?: {
      gender?: string | null;
      weightClass?: string | null;
    } | null;
  },
  event: {
    id: string;
    title: string;
    date?: Date | string | null;
    location: string;
    entryFee?: number | null;
  }
): Promise<DigitalMeetTicketPayload> {
  let meta: RegistrationPaymentMeta = {};
  try {
    if (reg.paymentRef && reg.paymentRef.startsWith("{")) {
      meta = JSON.parse(reg.paymentRef) as RegistrationPaymentMeta;
    }
  } catch {}

  const ticketCode = meta.ticketCode || `IPF-MEET-2026-${reg.id.slice(-6).toUpperCase()}`;
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
  const verificationUrl = `${appUrl}/verify/${ticketCode}`;
  const qrDataUrl = await generateQrDataUrl(verificationUrl, { width: 300, margin: 1 });

  return {
    registrationId: reg.id,
    ticketCode,
    meetId: event.id,
    meetTitle: event.title,
    meetDate: event.date
      ? new Date(event.date).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "Date to be announced",
    meetVenue: event.location.split(",")[0]?.trim() || event.location,
    meetCity: event.location.split(",")[1]?.trim() || "",

    athleteId: user.id,
    athleteName: user.name || "Federation Lifter",
    athleteEmail: user.email || "",
    athletePhoto: user.image || null,
    gender: user.profile?.gender || meta.gender || "MALE",
    weightClass:
      meta.declaredWeightClass ||
      (user.profile?.weightClass ? `${user.profile.weightClass.replace("WC_", "").replace("_PLUS", "+")} KG` : "—"),
    division: (reg.division || "OPEN").replace(/_/g, " "),
    equipment: (reg.equipment || "RAW").replace(/_/g, " "),

    lotNumber: reg.lotNumber || meta.lotNumber || 0,
    flight:
      meta.flight ||
      (reg.lotNumber
        ? `Flight ${String.fromCharCode(65 + Math.min(Math.floor((reg.lotNumber - 1) / 14), 5))}`
        : "Flight Assignment Pending"),
    weighInTime: meta.weighInTime || "07:00 AM – 09:00 AM (Scale 1)",
    liftingTime: meta.liftingTime || "10:00 AM Sharp",

    squatOpener: meta.squatOpener || 210,
    benchOpener: meta.benchOpener || 140,
    deadliftOpener: meta.deadliftOpener || 230,
    squatRackPin: meta.squatRackPin || 12,
    benchRackPin: meta.benchRackPin || 8,

    paymentTxnId: meta.paymentTxnId || "PENDING_PAYMENT",
    amountPaid: meta.amountPaid ?? (event.entryFee || 0),
    status: reg.status || "PENDING_PAYMENT",
    qrDataUrl,
    verificationUrl,
    registeredAt: meta.registeredAt || new Date().toISOString(),
  };
}

/**
 * Fetch meet registration details, current athlete profile, and existing registration
 */
export async function getMeetRegistrationDetailsAction(
  meetId: string
): Promise<MeetRegistrationDetailsResponse> {
  try {
    const session = await auth();
    const event = await ensureEventExistsInDb(meetId);

    if (!event) {
      return { success: false, error: "Championship meet not found." };
    }

    // Load JSON event info for rich metadata if available
    let jsonMeetData: SiteEventMetadata = {};
    try {
      // Read through the CMS store (database first) so admin edits show everywhere.
      const data = await readSiteContent<SiteEventsContent>("events", { events: [], announcements: [] });
      jsonMeetData = data.events?.find((e) => e.id === meetId) || {};
    } catch {}

    const meetDetails = {
      id: event.id,
      title: event.title,
      dates:
        jsonMeetData.dates ||
        new Date(event.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
      city: jsonMeetData.city || event.location,
      venue: jsonMeetData.venue || event.location,
      prizePool: jsonMeetData.prizePool || "₹5,00,000",
      entryFee: jsonMeetData.entryFee || `₹${event.entryFee.toLocaleString("en-IN")}`,
      entryFeeNumeric: event.entryFee || 2500,
      status: event.status,
      daysLeft:
        typeof jsonMeetData.daysLeft === "number"
          ? jsonMeetData.daysLeft
          : Math.max(0, Math.ceil((new Date(event.date).getTime() - Date.now()) / 86_400_000)),
      divisions: jsonMeetData.divisions || ["Senior Men", "Senior Women", "Junior", "Sub-Junior"],
      circularUrl: jsonMeetData.circularUrl || "/circulars",
    };

    if (!session?.user?.id) {
      return {
        success: true,
        meet: meetDetails,
        currentUser: null,
        existingRegistration: null,
      };
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: {
        profile: true,
        memberships: {
          where: { status: "ACTIVE" },
          orderBy: { endDate: "desc" },
          take: 1,
        },
        registrations: {
          where: { eventId: event.id },
          include: { event: true },
        },
      },
    });

    if (!user) {
      return {
        success: true,
        meet: meetDetails,
        currentUser: null,
        existingRegistration: null,
      };
    }

    const activeMembership = user.memberships[0];
    const currentUserInfo = {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: user.role,
      gender: user.profile?.gender,
      weightClass: user.profile?.weightClass?.replace("WC_", ""),
      activeMembershipCard: activeMembership?.cardNumber,
      hasActiveMembership: !!activeMembership,
    };

    let existingRegistrationPayload: DigitalMeetTicketPayload | null = null;
    const existingReg = user.registrations[0];
    if (existingReg) {
      existingRegistrationPayload = await parseRegistrationTicket(existingReg, user, event);
    }

    return {
      success: true,
      meet: meetDetails,
      currentUser: currentUserInfo,
      existingRegistration: existingRegistrationPayload,
    };
  } catch (err: unknown) {
    console.error("Failed to load meet registration details:", err);
    return { success: false, error: errorMessage(err) || "Failed to load registration details." };
  }
}

/**
 * Register Athlete for a Championship Meet
 */
export async function registerAthleteForMeetAction(
  input: MeetRegistrationFormInput
): Promise<{
  success: boolean;
  error?: string;
  ticket?: DigitalMeetTicketPayload;
}> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: false, error: "Please sign in to register for championship meets." };
    }

    if (!input.antiDopingAccepted) {
      return { success: false, error: "You must accept the WADA/NADA Anti-Doping declaration." };
    }

    if (!input.squatOpener || !input.benchOpener || !input.deadliftOpener) {
      return { success: false, error: "Please enter planned opening attempts for Squat, Bench, and Deadlift." };
    }
    const openers = [input.squatOpener, input.benchOpener, input.deadliftOpener];
    if (openers.some((w) => !Number.isFinite(w) || w < 20 || w > 600 || Math.round(w * 4) !== w * 4)) {
      return {
        success: false,
        error: "Openers must be between 20 and 600 kg, in 0.25 kg steps.",
      };
    }
    if (input.gender !== "MALE" && input.gender !== "FEMALE") {
      return { success: false, error: "Please select a gender category." };
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: { profile: true },
    });

    if (!user) {
      return { success: false, error: "User account not found." };
    }

    const event = await ensureEventExistsInDb(input.meetId);
    if (!event) {
      return { success: false, error: "Selected meet does not exist." };
    }
    if (event.status === "COMPLETED" || new Date(event.registrationClose).getTime() < Date.now()) {
      return { success: false, error: "Registration for this meet has closed." };
    }

    // Map weight class to WeightClass enum (only IPF classes valid for the gender)
    const cleanWc = input.weightClass.replace(/[^0-9+]/g, "");
    const VALID_CLASSES: Record<"MALE" | "FEMALE", string[]> = {
      MALE: ["59", "66", "74", "83", "93", "105", "120", "120+", "+120"],
      FEMALE: ["47", "52", "57", "63", "69", "76", "84", "84+", "+84"],
    };
    if (!VALID_CLASSES[input.gender as "MALE" | "FEMALE"].includes(cleanWc)) {
      return {
        success: false,
        error: `${input.weightClass} is not an IPF ${input.gender === "FEMALE" ? "women's" : "men's"} weight class.`,
      };
    }
    let enumWc: WeightClass = WeightClass.WC_83;
    if (cleanWc === "47") enumWc = WeightClass.WC_47;
    else if (cleanWc === "52") enumWc = WeightClass.WC_52;
    else if (cleanWc === "57") enumWc = WeightClass.WC_57;
    else if (cleanWc === "59") enumWc = WeightClass.WC_59;
    else if (cleanWc === "63") enumWc = WeightClass.WC_63;
    else if (cleanWc === "66") enumWc = WeightClass.WC_66;
    else if (cleanWc === "69") enumWc = WeightClass.WC_69;
    else if (cleanWc === "74") enumWc = WeightClass.WC_74;
    else if (cleanWc === "76") enumWc = WeightClass.WC_76;
    else if (cleanWc === "83") enumWc = WeightClass.WC_83;
    else if (cleanWc === "84") enumWc = WeightClass.WC_84;
    else if (cleanWc === "84+" || cleanWc === "+84") enumWc = WeightClass.WC_84_PLUS;
    else if (cleanWc === "93") enumWc = WeightClass.WC_93;
    else if (cleanWc === "105") enumWc = WeightClass.WC_105;
    else if (cleanWc === "120") enumWc = WeightClass.WC_120;
    else if (cleanWc === "120+" || cleanWc === "+120") enumWc = WeightClass.WC_120_PLUS;

    // Map division
    let enumDivision: Division = Division.OPEN;
    if (input.division === "JUNIOR") enumDivision = Division.JUNIOR;
    else if (input.division === "SUB_JUNIOR") enumDivision = Division.SUB_JUNIOR;
    else if (input.division === "MASTER_1") enumDivision = Division.MASTER_1;
    else if (input.division === "MASTER_2") enumDivision = Division.MASTER_2;
    else if (input.division === "MASTER_3") enumDivision = Division.MASTER_3;
    else if (input.division === "MASTER_4") enumDivision = Division.MASTER_4;

    // Map equipment
    let enumEquip: EquipmentType = EquipmentType.RAW;
    if (input.equipment === "EQUIPPED") enumEquip = EquipmentType.EQUIPPED;
    else if (input.equipment === "CLASSIC_RAW") enumEquip = EquipmentType.CLASSIC_RAW;

    // Determine payment requirement: paid meets remain PENDING_PAYMENT until verified via webhook or Admin approval
    const entryFee = Number(event.entryFee || 0);
    const requiresPayment = entryFee > 0;
    const initialStatus = requiresPayment ? MeetStatus.PENDING_PAYMENT : MeetStatus.APPROVED;

    let assignedLot: number | null = null;
    if (!requiresPayment) {
      const existingLots = await prisma.meetRegistration.findMany({
        where: { eventId: event.id },
        select: { lotNumber: true },
      });
      const takenLots = new Set(existingLots.map((r) => r.lotNumber).filter(Boolean));
      let nextLot = 1;
      while (takenLots.has(nextLot) && takenLots.size < 200) {
        nextLot++;
      }
      assignedLot = nextLot;
    }

    // Determine flight group based on weight class & division
    const heavyClasses = ["93", "105", "120", "+120", "120+"];
    const flight = heavyClasses.includes(cleanWc) ? "Flight B (Heavyweights)" : "Flight A (Middleweights)";

    const ticketCode = `IPF-MEET-${new Date(event.date).getFullYear()}-${cleanWc}${input.gender.charAt(0)}-${assignedLot ? String(assignedLot).padStart(3, "0") : "PND"}`;
    const paymentTxnId = requiresPayment
      ? (input.paymentUtr?.trim() || "PENDING_PAYMENT")
      : "FREE_ENTRY";

    // Metadata payload saved in paymentRef
    const metadataPayload = {
      ticketCode,
      paymentTxnId,
      submittedUtr: input.paymentUtr?.trim() || null,
      paymentMethod: input.paymentMethod || "UPI Express QR",
      amountPaid: requiresPayment ? 0 : 0,
      expectedFee: entryFee,
      gender: input.gender,
      declaredWeightClass: `${cleanWc} KG`,
      // Self-declared. The bodyweight column is only written by a weigh-in.
      bodyweightEstimate: input.bodyweightEstimate || null,
      squatOpener: input.squatOpener,
      benchOpener: input.benchOpener,
      deadliftOpener: input.deadliftOpener,
      squatRackPin: input.squatRackPin || 12,
      benchRackPin: input.benchRackPin || 8,
      benchSafetyPin: input.benchSafetyPin || 5,
      coachName: input.coachName?.trim() || "Self-Coached / Corner Support",
      coachPhone: input.coachPhone?.trim() || null,
      flight,
      weighInTime: "07:00 AM – 09:00 AM (Official Weigh-In Scale Room)",
      liftingTime: "10:00 AM Sharp (Championship Platform)",
      lotNumber: assignedLot,
      registeredAt: new Date().toISOString(),
    };

    const registration = await prisma.$transaction(async (tx) => {
      // 1. Update or create Profile with category/gender
      await tx.profile.upsert({
        where: { userId: user.id },
        update: {
          gender: input.gender as Gender,
          weightClass: enumWc,
        },
        create: {
          userId: user.id,
          gender: input.gender as Gender,
          weightClass: enumWc,
        },
      });

      // Preserve already-approved status if athlete is merely updating openers
      const existingReg = await tx.meetRegistration.findUnique({
        where: { userId_eventId: { userId: user.id, eventId: event.id } },
        select: { status: true, lotNumber: true, paymentRef: true },
      });
      // Editing an entry must not erase an official weigh-in.
      let weighIn: { weighInBodyweight?: unknown; weighedInAt?: unknown } = {};
      try {
        if (existingReg?.paymentRef?.startsWith("{")) {
          const { weighInBodyweight, weighedInAt } = JSON.parse(existingReg.paymentRef);
          if (weighedInAt) weighIn = { weighInBodyweight, weighedInAt };
        }
      } catch {
        weighIn = {};
      }
      const finalStatus =
        existingReg?.status === MeetStatus.APPROVED ? MeetStatus.APPROVED : initialStatus;
      const finalLot = existingReg?.lotNumber ?? assignedLot;

      // 2. Upsert MeetRegistration
      const reg = await tx.meetRegistration.upsert({
        where: {
          userId_eventId: {
            userId: user.id,
            eventId: event.id,
          },
        },
        update: {
          division: enumDivision,
          equipment: enumEquip,
          status: finalStatus,
          ...(finalLot !== null ? { lotNumber: finalLot } : {}),
          coachPhone: input.coachPhone?.trim() || undefined,
          paymentRef: JSON.stringify({ ...metadataPayload, ...weighIn, lotNumber: finalLot }),
        },
        create: {
          userId: user.id,
          eventId: event.id,
          division: enumDivision,
          equipment: enumEquip,
          status: finalStatus,
          lotNumber: finalLot,
          coachPhone: input.coachPhone?.trim() || undefined,
          paymentRef: JSON.stringify({ ...metadataPayload, ...weighIn, lotNumber: finalLot }),
        },
      });

      // 3. Enroll into Result table only when entry is APPROVED (free meet or already paid)
      if (finalStatus === MeetStatus.APPROVED) {
        await tx.result.upsert({
          where: {
            userId_eventId: {
              userId: user.id,
              eventId: event.id,
            },
          },
          // Openers live in the registration metadata. Result attempts stay
          // empty until a referee decision: a positive value means GOOD LIFT.
          update: {},
          create: {
            userId: user.id,
            eventId: event.id,
            version: 1,
            total: 0,
            ipfGlPoints: 0,
          },
        });
      }

      // 4. Create Audit Log entry
      await tx.auditLog.create({
        data: {
          adminId: user.id,
          action:
            finalStatus === MeetStatus.APPROVED
              ? "CHAMPIONSHIP_ENTRY_APPROVED"
              : "CHAMPIONSHIP_ENTRY_SUBMITTED_PENDING_PAYMENT",
          entityType: "MEET_REGISTRATION",
          entityId: reg.id,
          details: JSON.stringify({
            meetTitle: event.title,
            ticketCode,
            weightClass: `${cleanWc} KG`,
            division: input.division,
            equipment: input.equipment,
            lotNumber: finalLot,
            status: finalStatus,
          }),
        },
      });

      return reg;
    });

    revalidateTag("admin-dashboard", "max");
    revalidateTag("events", "max");
    revalidateTag("live-arena", "max");
    revalidatePath("/dashboard");
    revalidatePath("/championships");
    revalidatePath(`/championships/${event.id}/register`);
    revalidatePath("/admin");
    revalidatePath("/admin/live-scoring");
    revalidatePath("/admin/weigh-in");
    revalidatePath("/live");

    const fullTicket = await parseRegistrationTicket(registration, user, event);

    return {
      success: true,
      ticket: fullTicket,
    };
  } catch (err: unknown) {
    console.error("Failed to register athlete for meet:", err);
    return { success: false, error: errorMessage(err) || "Failed to submit registration." };
  }
}

/**
 * Fetch all active meet registrations for the logged-in athlete to display in Dashboard
 */
export async function getUserActiveRegistrationsAction(): Promise<{
  success: boolean;
  registrations?: DigitalMeetTicketPayload[];
  error?: string;
}> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { success: true, registrations: [] };
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: {
        profile: true,
        registrations: {
          include: { event: true },
          orderBy: { event: { date: "asc" } },
        },
      },
    });

    if (!user || !user.registrations.length) {
      return { success: true, registrations: [] };
    }

    const ticketPromises = user.registrations.map((reg) =>
      parseRegistrationTicket(reg, user, reg.event)
    );
    const tickets = await Promise.all(ticketPromises);

    return {
      success: true,
      registrations: tickets,
    };
  } catch (err: unknown) {
    console.error("Failed to fetch athlete active registrations:", err);
    return { success: false, error: errorMessage(err) || "Failed to load active registrations." };
  }
}
