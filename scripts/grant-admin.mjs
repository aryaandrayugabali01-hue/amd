import { neon } from "@neondatabase/serverless";

const connectionString = process.env.DATABASE_URL;
const email = (process.argv[2] ?? "").trim().toLowerCase();

if (!connectionString) {
  console.error("DATABASE_URL belum diatur.");
  process.exit(1);
}
if (!email || !email.includes("@") || !email.split("@")[1]?.includes(".") || email.includes(" ")) {
  console.error("Pemakaian: npm run admin:grant -- email@domain.com");
  process.exit(1);
}

const sql = neon(connectionString);
const rows = await sql` 
  UPDATE app_users
  SET role = 'admin', updated_at = NOW()
  WHERE normalized_email = ${email}
  RETURNING id, email, display_name, role
`;

if (!rows.length) {
  console.error("Akun tidak ditemukan. Daftarkan akun terlebih dahulu, lalu jalankan perintah ini.");
  process.exit(1);
}

console.log("Role Admin diberikan:");
console.log(rows[0]);
