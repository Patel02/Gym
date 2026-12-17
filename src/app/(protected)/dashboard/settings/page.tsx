import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { Settings } from "lucide-react";
import { revalidatePath } from "next/cache";
import { Gender, WeightClass } from "@prisma/client";
import { z } from "zod";

const settingsSchema = z.object({
  gender: z.nativeEnum(Gender),
  weightClass: z.nativeEnum(WeightClass),
  club: z.string().trim().max(120).optional(),
  state: z.string().trim().max(60).optional(),
});

export default async function AthleteSettingsPage() {
  const session = await auth();
  if (!session || !session.user?.id) redirect("/login");

  const profile = await prisma.profile.findUnique({
    where: { userId: session.user.id },
    include: { club: true },
  });

  const updateProfile = async (formData: FormData) => {
    "use server";
    const actionSession = await auth();
    if (!actionSession?.user?.id) {
      redirect("/login");
    }

    const parsed = settingsSchema.safeParse({
      gender: formData.get("gender"),
      weightClass: formData.get("weightClass"),
      club: typeof formData.get("club") === "string" ? formData.get("club") : undefined,
      state: typeof formData.get("state") === "string" ? formData.get("state") : undefined,
    });

    if (!parsed.success) {
      return;
    }

    const { gender, weightClass, club: clubName, state: clubState } = parsed.data;
    let clubId: string | undefined = undefined;
    if (clubName && clubName.length > 0) {
      const club = await prisma.club.upsert({
        where: { name: clubName },
        update: clubState ? { state: clubState } : {},
        create: { name: clubName, state: clubState || "Gujarat" },
      });
      clubId = club.id;
    }

    await prisma.profile.upsert({
      where: { userId: actionSession.user.id },
      update: { gender, weightClass, ...(clubId ? { clubId } : {}) },
      create: { userId: actionSession.user.id, gender, weightClass, ...(clubId ? { clubId } : {}) },
    });

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/profile");
  };

  return (
    <div className="max-w-[800px] mx-auto bg-[#0a0a0a] border border-white/10 rounded-xl p-8 shadow-2xl">
      <h1 className="text-2xl font-heading font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-2">
        <Settings className="text-gym-primary w-6 h-6" />
        Athlete <span className="text-gym-primary">Settings</span>
      </h1>
      <p className="text-gray-400 text-xs font-bold uppercase tracking-widest mb-8">
        Manage your competitive category and federation profile details.
      </p>

      <form action={updateProfile} className="flex flex-col gap-6">
        <div>
          <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Gender</label>
          <select
            name="gender"
            defaultValue={profile?.gender || "MALE"}
            className="w-full bg-[#151515] border border-white/10 rounded-lg px-4 py-3 text-white text-sm focus:border-gym-primary focus:outline-none"
          >
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Weight Class</label>
          <select
            name="weightClass"
            defaultValue={profile?.weightClass || "WC_83"}
            className="w-full bg-[#151515] border border-white/10 rounded-lg px-4 py-3 text-white text-sm focus:border-gym-primary focus:outline-none"
          >
            <optgroup label="Women Weight Classes">
              <option value="WC_47">47 KG (Women)</option>
              <option value="WC_52">52 KG (Women)</option>
              <option value="WC_57">57 KG (Women)</option>
              <option value="WC_63">63 KG (Women)</option>
              <option value="WC_69">69 KG (Women)</option>
              <option value="WC_76">76 KG (Women)</option>
              <option value="WC_84">84 KG (Women)</option>
              <option value="WC_84_PLUS">84+ KG (Women)</option>
            </optgroup>
            <optgroup label="Men Weight Classes">
              <option value="WC_59">59 KG (Men)</option>
              <option value="WC_66">66 KG (Men)</option>
              <option value="WC_74">74 KG (Men)</option>
              <option value="WC_83">83 KG (Men)</option>
              <option value="WC_93">93 KG (Men)</option>
              <option value="WC_105">105 KG (Men)</option>
              <option value="WC_120">120 KG (Men)</option>
              <option value="WC_120_PLUS">120+ KG (Men)</option>
            </optgroup>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Gym / Club Affiliation</label>
            <input
              type="text"
              name="club"
              defaultValue={profile?.club?.name || ""}
              placeholder="e.g. Iron Clad Gym Ahmedabad"
              className="w-full bg-[#151515] border border-white/10 rounded-lg px-4 py-3 text-white text-sm focus:border-gym-primary focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">State Unit</label>
            <input
              type="text"
              name="state"
              defaultValue={profile?.club?.state || "Gujarat"}
              placeholder="e.g. Gujarat"
              className="w-full bg-[#151515] border border-white/10 rounded-lg px-4 py-3 text-white text-sm focus:border-gym-primary focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="bg-gym-primary hover:bg-orange-600 text-black font-bold uppercase tracking-widest text-xs py-3 rounded-lg transition-colors mt-4"
        >
          Save Changes
        </button>
      </form>
    </div>
  );
}
