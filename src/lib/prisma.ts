import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/client'

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error('DATABASE_URL is not configured')
}

const databaseUrl = new URL(connectionString)
// Respect sslmode from the URL. Local databases (and sslmode=disable) connect
// without TLS; hosted databases (Supabase, Neon, RDS...) use TLS.
const sslMode = (databaseUrl.searchParams.get('sslmode') || '').toLowerCase()
databaseUrl.searchParams.delete('sslmode')
const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(databaseUrl.hostname)
const useSsl = sslMode ? sslMode !== 'disable' : !isLocalHost
// Supabase's pooler certificate is not in Node's default CA store, so certificate
// verification is opt-in. Set DATABASE_SSL_REJECT_UNAUTHORIZED=true when your
// provider's CA is trusted (or provide it via NODE_EXTRA_CA_CERTS).
const sslOptions = useSsl
  ? { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'true' }
  : false

if (
  process.env.NODE_ENV === 'production' &&
  databaseUrl.hostname.includes('supabase') &&
  databaseUrl.port === '5432'
) {
  console.warn(
    '[Prisma/pg Pool] Production Supabase DATABASE_URL is using direct port 5432. Switch runtime DATABASE_URL to pooler port 6543 and set DIRECT_URL for migrations.'
  )
}

const rawPoolMax = Number.parseInt(process.env.DATABASE_POOL_MAX || '', 10)
const poolMax = Number.isFinite(rawPoolMax) && rawPoolMax > 0 ? Math.min(rawPoolMax, 20) : 3

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient
  pool?: Pool
}

// Resilient connection pool tuned for serverless PostgreSQL / Supabase pooler
const pool =
  globalForPrisma.pool ??
  new Pool({
    connectionString: databaseUrl.toString(),
    ssl: sslOptions,
    max: poolMax,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 8000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 2000,
    allowExitOnIdle: true,
  })

// Prevent unhandled errors when Supabase drops idle connections
pool.on('error', (err) => {
  console.warn('[Prisma/pg Pool] Idle client connection closed or reset by server, discarding socket:', err?.message || err)
})

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.pool = pool
}

const createClient = () => {
  const adapter = new PrismaPg(pool)
  const baseClient = new PrismaClient({ adapter })

  // Auto-retry transient socket/connection drops seamlessly
  const extendedClient = baseClient.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          let attempts = 0
          while (attempts < 2) {
            try {
              return await query(args)
            } catch (error: unknown) {
              attempts++
              const msg = error instanceof Error ? error.message : String(error ?? '')
              const code =
                typeof error === 'object' &&
                error !== null &&
                'code' in error &&
                typeof error.code === 'string'
                  ? error.code
                  : ''
              const isConnectionError =
                msg.includes('Connection terminated') ||
                msg.includes('connection closed') ||
                msg.includes('Connection closed') ||
                msg.includes('socket has been ended') ||
                msg.includes('ECONNRESET') ||
                msg.includes('EPIPE') ||
                code === 'P1001' ||
                code === 'P1017'

              if (isConnectionError && attempts < 2) {
                console.warn(
                  `[Prisma Auto-Retry] Socket dropped on ${String(model)}.${String(operation)} (attempt ${attempts}/2). Reconnecting...`
                )
                await new Promise((resolve) => setTimeout(resolve, 200 * attempts))
                continue
              }
              throw error
            }
          }
        },
      },
    },
  })

  return extendedClient as unknown as PrismaClient
}

export const prisma = globalForPrisma.prisma ?? createClient()

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}

