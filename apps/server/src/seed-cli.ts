import { connectDb } from './db/index.js';
import { seedSamples, activeBrand, migrateToWorkspaces } from './lib/workspace.js';

// Usage: npm run seed -- user@example.com   (adds the sample projects to that user's current workspace)
const email = process.argv[2]?.toLowerCase();
if (!email) { console.error('Usage: npm run seed -- <user email>'); process.exit(1); }
const db = await connectDb();
await migrateToWorkspaces(db);
const user = await db.users.findOne({ email });
if (!user?.currentWorkspaceId) { console.error(`No user/workspace for ${email}`); process.exit(1); }
const ws = (await db.workspaces.findById(user.currentWorkspaceId))!;
const brand = (await activeBrand(db, ws)) ?? (await db.brands.findOne({ workspaceId: ws._id }));
if (!brand) { console.error('Workspace has no brand'); process.exit(1); }
console.log(`Seeded ${await seedSamples(db, ws._id, brand)} sample projects (marked as samples until reviewed).`);
await db.driver.close();
