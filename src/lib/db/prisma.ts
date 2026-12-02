import { PrismaClient, type User } from "@prisma/client";
import {
  DEFAULT_LOCAL_USER_EMAIL,
  DEFAULT_LOCAL_USER_NAME,
} from "@/lib/domain/constants";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Retorna o usuário atual da sessão.
 * No v1 local (SQLite), garante automaticamente o perfil padrão sem fricção de login.
 * Na migração para Supabase, basta substituir esta função por leitura do token Supabase Auth.
 */
export async function getCurrentUser(): Promise<User> {
  return prisma.user.upsert({
    where: { email: DEFAULT_LOCAL_USER_EMAIL },
    update: {},
    create: {
      name: DEFAULT_LOCAL_USER_NAME,
      email: DEFAULT_LOCAL_USER_EMAIL,
      currentSemester: "7º Período · Medicina UVV (Método ABL)",
    },
  });
}
