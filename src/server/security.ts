import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import crypto from 'crypto';

export function securityHeadersMiddleware() {
  return helmet({
    // Keep preview iframe & Vite dev client compatible while enforcing strict header protections
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    noSniff: true
  });
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Troppi tentativi di autenticazione. Attendi 15 minuti prima di riprovare.'
  }
});

export const apiWriteRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Troppe richieste in breve tempo. Riprova tra qualche minuto.'
  }
});

export function timingSafeSecretMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export const registerProfileSchema = z.object({
  name: z.string().trim().min(2, 'Nome obbligatorio (almeno 2 caratteri).').max(120),
  role: z.enum(['private_client', 'photographer']).default('private_client'),
  phone: z.string().trim().max(40).optional(),
  referralCode: z.string().trim().max(40).optional(),
  photographerStudioName: z.string().trim().max(150).optional()
});

export const bootstrapAdminSchema = z.object({
  email: z.string().trim().email('Indirizzo email non valido.'),
  name: z.string().trim().min(2, 'Nome amministratore obbligatorio.').max(120),
  password: z.string().min(10, 'La password Admin deve contenere almeno 10 caratteri.').max(128),
  bootstrapSecret: z.string().min(1, 'Codice segreto bootstrap obbligatorio.')
});

export const adminApprovalActionSchema = z.object({
  status: z.enum(['approved', 'rejected', 'suspended']),
  rejectionReason: z.string().trim().max(500).optional(),
  assignedPriceListId: z.string().trim().optional(),
  priceListCode: z.string().trim().optional(),
  manualDiscountType: z.enum(['percentage', 'fixed']).optional(),
  manualDiscountValue: z.number().min(0).optional(),
  referralCode: z.string().trim().max(40).optional(),
  discountPercent: z.number().min(0).max(100).optional(),
  commissionPercent: z.number().min(0).max(100).optional(),
  deferredPayment: z.boolean().optional()
});
