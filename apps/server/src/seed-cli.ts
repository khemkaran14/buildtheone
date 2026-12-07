import { connectDb } from './db/index.js';
import { seedSamples } from './lib/workspace.js';

// Usage: npm run seed -- user@example.com   (adds the sample projects to that user's workspace)
const email = process.argv[2];
if (!email) { console.error('Usage: npm run seed -- <user email>'); process.exit(1); }
const db = await connectDb();
const user = await db.users.findOne({ email: email.toLowerCase() });
if (!user) { console.error(`No user ${email}`); process.exit(1); }
const brand = (user.activeBrandId && (await db.brands.findById(user.activeBrandId))) || (await db.brands.findOne({ ownerId: user._id }));
if (!brand) { console.error('User has no brand'); process.exit(1); }
console.log(`Seeded ${await seedSamples(db, user._id, brand)} sample projects (marked as samples until reviewed).`);
await db.driver.close();
