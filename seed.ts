import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "../api/queries/connection";
import { findUserByEmail } from "../api/queries/users";
import { hashPassword } from "../api/local-auth";
import { users, type InsertUser } from "./schema";

type SeedAccount = {
  name: string;
  email: string;
  role: "admin" | "user";
  passwordEnv: string;
};

const accounts: SeedAccount[] = [
  { name: "Шапих Нұрмұхаммед", email: "nukhansh99@gmail.com", role: "admin", passwordEnv: "PYSER_SEED_ADMIN_PASSWORD" },
  { name: "Орынбасар Аян", email: "lolkek90_90@mail.ru", role: "user", passwordEnv: "PYSER_SEED_STUDENT_PASSWORD" },
];

function temporaryPassword() {
  return `${randomBytes(12).toString("base64url")}!`;
}

async function seed() {
  const db = getDb();
  console.log("Seeding requested Pyser accounts...");

  for (const account of accounts) {
    const email = account.email.toLowerCase();
    const existing = await findUserByEmail(email);
    const suppliedPassword = process.env[account.passwordEnv];
    const initialPassword = suppliedPassword || (!existing ? temporaryPassword() : null);
    const passwordHash = initialPassword ? await hashPassword(initialPassword) : undefined;

    if (existing) {
      await db.update(users).set({
        name: account.name,
        email,
        role: account.role,
        platformRole: "student",
        ...(passwordHash ? { passwordHash } : {}),
      }).where(eq(users.id, existing.id));
      console.log(`${account.name}: existing account updated${passwordHash ? " with a new password" : ""}.`);
      continue;
    }

    const values: InsertUser = {
      unionId: `email:${email}`,
      name: account.name,
      email,
      role: account.role,
      platformRole: "student",
      passwordHash,
      character: "basic",
    };
    await db.insert(users).values(values);
    console.log(`${account.name}: account created.`);
    if (!suppliedPassword && initialPassword) {
      console.log(`TEMPORARY_LOGIN ${email} ${initialPassword}`);
    }
  }

  console.log("Done.");
}

seed()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
