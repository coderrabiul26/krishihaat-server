import "dotenv/config";
import { createRequire } from "module";
import path from "path";
import mongoose from "mongoose";
import { connectDB } from "../config/db";
import { env } from "../config/env";
import { BatchModel } from "../modules/batch/batch.model";
import { CropModel } from "../modules/crop/crop.model";
import { OrderModel } from "../modules/order/order.model";
import { PaymentModel } from "../modules/payment/payment.model";

async function hashPassword(password: string): Promise<string> {
  // Use Better Auth's password hasher so seeded credentials work with the web app's Better Auth setup.
  // Resolved from the sibling web package (monorepo) to avoid adding a duplicate dependency to the API.
  try {
    const webPkg = path.resolve(__dirname, "../../../web/package.json");
    const req = createRequire(webPkg);
    const mod = req("better-auth/crypto") as { hashPassword: (p: string) => Promise<string> };
    return await mod.hashPassword(password);
  } catch (err) {
    throw new Error(
      "Could not load better-auth/crypto from ../web. Run this seed from the monorepo with web dependencies installed. " +
        (err instanceof Error ? err.message : ""),
    );
  }
}

type SeedUser = {
  name: string;
  email: string;
  password: string;
  role: "user" | "operator" | "admin";
  phone: string;
  district: string;
  address: string;
  farmName?: string;
  isVerified: boolean;
  image?: string;
};

const users: SeedUser[] = [
  {
    name: "KrishiHaat Admin",
    email: env.ADMIN_EMAIL || "admin@krishihaat.local",
    password: env.ADMIN_PASSWORD || "Admin@123",
    role: "admin",
    phone: "01700000001",
    district: "Dhaka",
    address: "Dhaka, Bangladesh",
    isVerified: true,
  },
  {
    name: "Rahim Uddin",
    email: "operator.rahim@krishihaat.local",
    password: "Operator@123",
    role: "operator",
    phone: "01700000002",
    district: "Rajshahi",
    address: "Bagha, Rajshahi",
    farmName: "Rahim Mango Collective",
    isVerified: true,
  },
  {
    name: "Fatema Begum",
    email: "operator.fatema@krishihaat.local",
    password: "Operator@123",
    role: "operator",
    phone: "01700000003",
    district: "Bogura",
    address: "Sherpur, Bogura",
    farmName: "Fatema Agro Group",
    isVerified: true,
  },
  {
    name: "Nadia Akter",
    email: "buyer.nadia@krishihaat.local",
    password: "Buyer@123",
    role: "user",
    phone: "01700000004",
    district: "Dhaka",
    address: "Mirpur, Dhaka",
    isVerified: false,
  },
];

const crops = [
  { name: "Mango (Himsagar)", category: "Fruit", season: "Summer", image: "https://images.unsplash.com/photo-1553279768-865429fa0078?w=1200&q=80&auto=format&fit=crop", description: "Sweet Himsagar mangoes from northern Bangladesh, ideal for pre-order before peak harvest." },
  { name: "Tomato", category: "Vegetable", season: "Winter", image: "https://images.unsplash.com/photo-1546094096-0df4bcaaa337?w=1200&q=80&auto=format&fit=crop", description: "Fresh field tomatoes suitable for household and retail buyers." },
  { name: "Potato (Diamond)", category: "Vegetable", season: "Winter", image: "https://images.unsplash.com/photo-1518977676601-b53f82aba655?w=1200&q=80&auto=format&fit=crop", description: "Diamond variety potatoes with good storage quality." },
  { name: "BRRI Dhan 28 Rice", category: "Grain", season: "Spring", image: "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=1200&q=80&auto=format&fit=crop", description: "Popular BRRI dhan 28 paddy/rice from local farmer groups." },
  { name: "Red Lentil (Masoor)", category: "Pulse", season: "Winter", image: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?w=1200&q=80&auto=format&fit=crop", description: "Locally grown red lentils, cleaned and packed after harvest." },
  { name: "Mustard", category: "Spice", season: "Winter", image: "https://images.unsplash.com/photo-1471194402529-8e0f5a675de6?w=1200&q=80&auto=format&fit=crop", description: "Mustard seeds for oil and cooking, harvested by verified farmer groups." },
  { name: "Green Chili", category: "Spice", season: "Year-round", image: "https://images.unsplash.com/photo-1588252303782-cb80119abd6d?w=1200&q=80&auto=format&fit=crop", description: "Fresh green chilies with steady year-round supply." },
  { name: "Banana (Sagor)", category: "Fruit", season: "Year-round", image: "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?w=1200&q=80&auto=format&fit=crop", description: "Sagor bananas harvested at the right stage for transport and ripening." },
] as const;

function daysFromNow(days: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

async function upsertAuthUser(db: mongoose.mongo.Db, u: SeedUser) {
  const now = new Date();
  const usersCol = db.collection("user") as any;
  const accountsCol = db.collection("account") as any;
  const { ObjectId } = mongoose.mongo as any;

  const existing = await usersCol.findOne({ email: u.email.toLowerCase() });
  let userId: any;
  if (existing?._id) {
    userId = existing._id;
    await usersCol.updateOne(
      { _id: userId },
      {
        $set: {
          name: u.name,
          email: u.email.toLowerCase(),
          emailVerified: true,
          image: u.image ?? null,
          role: u.role,
          phone: u.phone,
          district: u.district,
          address: u.address,
          farmName: u.farmName ?? null,
          isVerified: u.isVerified,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
    );
  } else {
    userId = new ObjectId();
    await usersCol.insertOne({
      _id: userId,
      id: String(userId),
      name: u.name,
      email: u.email.toLowerCase(),
      emailVerified: true,
      image: u.image ?? null,
      role: u.role,
      phone: u.phone,
      district: u.district,
      address: u.address,
      farmName: u.farmName ?? null,
      isVerified: u.isVerified,
      createdAt: now,
      updatedAt: now,
    });
  }

  const hashed = await hashPassword(u.password);
  const accountFilter = { providerId: "credential", userId: String(userId) };
  const accountExisting = await accountsCol.findOne(accountFilter);
  if (accountExisting?._id) {
    await accountsCol.updateOne(
      { _id: accountExisting._id },
      { $set: { accountId: String(userId), password: hashed, updatedAt: now } },
    );
  } else {
    await accountsCol.insertOne({
      _id: new ObjectId(),
      id: String(new ObjectId()),
      accountId: String(userId),
      providerId: "credential",
      userId: String(userId),
      password: hashed,
      createdAt: now,
      updatedAt: now,
    });
  }

  return { userId: String(userId), email: u.email.toLowerCase() };
}

async function main() {
  if (!env.MONGODB_URI) {
    throw new Error("MONGODB_URI is missing. Set it in api/.env before running the seed.");
  }

  await connectDB();
  const db = mongoose.connection.db;
  if (!db) throw new Error("MongoDB connection is not available.");

  console.log("Seeding users (Better Auth user/account collections)...");
  const seededUsers: Record<string, { userId: string; email: string }> = {};
  for (const u of users) {
    seededUsers[u.email.toLowerCase()] = await upsertAuthUser(db, u);
    console.log(`  user: ${u.role} ${u.email}`);
  }

  console.log("Seeding crops...");
  const cropDocs: Record<string, any> = {};
  for (const c of crops) {
    const doc = await CropModel.findOneAndUpdate(
      { name: c.name },
      { $set: { ...c, isActive: true } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    cropDocs[c.name] = doc;
    console.log(`  crop: ${c.name}`);
  }

  const rahim = { name: "Rahim Uddin", email: "operator.rahim@krishihaat.local", farmName: "Rahim Mango Collective" };
  const fatema = { name: "Fatema Begum", email: "operator.fatema@krishihaat.local", farmName: "Fatema Agro Group" };

  const batchDefs = [
    { key: "mango-rajshahi", operator: rahim, crop: "Mango (Himsagar)", title: "Rajshahi Himsagar Mango - Premium Grade", description: "Hand-picked Himsagar mangoes from Rajshahi orchards. Harvested at the right maturity for safe delivery.", image: "https://images.unsplash.com/photo-1605027990121-cbae9e0642df?w=1200&q=80&auto=format&fit=crop", district: "Rajshahi", harvestDate: daysFromNow(10), totalKg: 500, availableKg: 420, pricePerKg: 180, minOrderKg: 5, deliveryCharge: 120, status: "open" },
    { key: "tomato-bogura", operator: fatema, crop: "Tomato", title: "Bogura Winter Tomato Batch", description: "Fresh winter tomatoes grown in Bogura. Suitable for families and small retailers.", image: "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=1200&q=80&auto=format&fit=crop", district: "Bogura", harvestDate: daysFromNow(5), totalKg: 300, availableKg: 180, pricePerKg: 60, minOrderKg: 5, deliveryCharge: 80, status: "open" },
    { key: "potato-munshiganj", operator: fatema, crop: "Potato (Diamond)", title: "Munshiganj Diamond Potato Harvest", description: "Clean Diamond potatoes, sorted for size and quality.", image: "https://images.unsplash.com/photo-1590165482129-1b8b27698780?w=1200&q=80&auto=format&fit=crop", district: "Munshiganj", harvestDate: daysFromNow(7), totalKg: 800, availableKg: 800, pricePerKg: 35, minOrderKg: 10, deliveryCharge: 100, status: "open" },
    { key: "rice-naogaon", operator: rahim, crop: "BRRI Dhan 28 Rice", title: "Naogaon BRRI Dhan 28 Rice Lot", description: "Newly harvested BRRI Dhan 28 rice from Naogaon farmer collective.", image: "https://images.unsplash.com/photo-1536304993881-ff6e9eefa2a6?w=1200&q=80&auto=format&fit=crop", district: "Naogaon", harvestDate: daysFromNow(14), totalKg: 1000, availableKg: 650, pricePerKg: 55, minOrderKg: 20, deliveryCharge: 150, status: "open" },
    { key: "lentil-pabna", operator: fatema, crop: "Red Lentil (Masoor)", title: "Pabna Red Lentil Pre-Order", description: "Local masoor lentils, cleaned and ready after harvest.", image: "https://images.unsplash.com/photo-1515543904379-3d757afe72e4?w=1200&q=80&auto=format&fit=crop", district: "Pabna", harvestDate: daysFromNow(20), totalKg: 400, availableKg: 400, pricePerKg: 140, minOrderKg: 2, deliveryCharge: 90, status: "open" },
    { key: "mustard-tangail", operator: rahim, crop: "Mustard", title: "Tangail Mustard Seed Batch", description: "Mustard seeds from Tangail, good for oil pressing and household use.", image: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1200&q=80&auto=format&fit=crop", district: "Tangail", harvestDate: daysFromNow(12), totalKg: 250, availableKg: 250, pricePerKg: 110, minOrderKg: 5, deliveryCharge: 80, status: "open" },
    { key: "chili-jashore", operator: fatema, crop: "Green Chili", title: "Jashore Green Chili Fresh Pick", description: "Fresh green chilies harvested and delivered quickly after picking.", image: "https://images.unsplash.com/photo-1526346698789-22fd84314424?w=1200&q=80&auto=format&fit=crop", district: "Jashore", harvestDate: daysFromNow(3), totalKg: 150, availableKg: 60, pricePerKg: 90, minOrderKg: 2, deliveryCharge: 70, status: "open" },
    { key: "banana-narsingdi", operator: rahim, crop: "Banana (Sagor)", title: "Narsingdi Sagor Banana Lot", description: "Sagor bananas from Narsingdi, ideal for bulk buyers.", image: "https://images.unsplash.com/photo-1603833665858-e61d17a86224?w=1200&q=80&auto=format&fit=crop", district: "Narsingdi", harvestDate: daysFromNow(6), totalKg: 600, availableKg: 0, pricePerKg: 70, minOrderKg: 10, deliveryCharge: 100, status: "open" }, // sold out
    { key: "mango-chapainawabganj", operator: rahim, crop: "Mango (Himsagar)", title: "Chapainawabganj Mango Dispatch Batch", description: "Mango batch that has been harvested and dispatched to buyers.", image: "https://images.unsplash.com/photo-1591073113125-e46713c829ed?w=1200&q=80&auto=format&fit=crop", district: "Chapainawabganj", harvestDate: daysFromNow(-2), totalKg: 350, availableKg: 50, pricePerKg: 190, minOrderKg: 5, deliveryCharge: 120, status: "dispatched" },
    { key: "potato-dinajpur", operator: fatema, crop: "Potato (Diamond)", title: "Dinajpur Potato Delivered Batch", description: "Completed potato batch that has already been delivered.", image: "https://images.unsplash.com/photo-1508313880080-c4bef0730395?w=1200&q=80&auto=format&fit=crop", district: "Dinajpur", harvestDate: daysFromNow(-15), totalKg: 500, availableKg: 0, pricePerKg: 32, minOrderKg: 10, deliveryCharge: 100, status: "delivered" },
    { key: "tomato-rajshahi", operator: rahim, crop: "Tomato", title: "Rajshahi Tomato Small Batch", description: "Small open tomato batch for nearby city buyers.", image: "https://images.unsplash.com/photo-1607305387299-a3d9611cd469?w=1200&q=80&auto=format&fit=crop", district: "Rajshahi", harvestDate: daysFromNow(4), totalKg: 120, availableKg: 90, pricePerKg: 65, minOrderKg: 3, deliveryCharge: 60, status: "open" },
  ] as const;

  console.log("Seeding batches...");
  const batchDocs: Record<string, any> = {};
  for (const b of batchDefs) {
    const crop = cropDocs[b.crop];
    if (!crop) throw new Error(`Missing crop for batch ${b.key}: ${b.crop}`);
    const doc = await BatchModel.findOneAndUpdate(
      { title: b.title, operatorEmail: b.operator.email.toLowerCase() },
      {
        $set: {
          cropId: crop._id,
          cropName: crop.name,
          category: crop.category,
          title: b.title,
          description: b.description,
          image: b.image,
          district: b.district,
          harvestDate: b.harvestDate,
          totalKg: b.totalKg,
          availableKg: b.availableKg,
          pricePerKg: b.pricePerKg,
          minOrderKg: b.minOrderKg,
          deliveryCharge: b.deliveryCharge,
          status: b.status,
          operatorName: b.operator.name,
          operatorEmail: b.operator.email.toLowerCase(),
          farmName: b.operator.farmName,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    batchDocs[b.key] = doc;
    console.log(`  batch: ${b.status.padEnd(10)} ${b.title}`);
  }

  const buyer = { name: "Nadia Akter", email: "buyer.nadia@krishihaat.local", phone: "01700000004", address: "Mirpur, Dhaka", district: "Dhaka" as const };

  const orderDefs = [
    { key: "order-mango-paid", batchKey: "mango-rajshahi", quantityKg: 10, status: "confirmed", paymentStatus: "paid", tranId: "SEED-MANGO-PAID-001", valId: "SEEDVAL001", method: "BKASH", daysAgo: 2 },
    { key: "order-tomato-paid", batchKey: "tomato-bogura", quantityKg: 20, status: "confirmed", paymentStatus: "paid", tranId: "SEED-TOMATO-PAID-001", valId: "SEEDVAL002", method: "NAGAD", daysAgo: 3 },
    { key: "order-chili-paid", batchKey: "chili-jashore", quantityKg: 5, status: "dispatched", paymentStatus: "paid", tranId: "SEED-CHILI-PAID-001", valId: "SEEDVAL003", method: "VISA", daysAgo: 1 },
    { key: "order-potato-delivered", batchKey: "potato-dinajpur", quantityKg: 25, status: "delivered", paymentStatus: "paid", tranId: "SEED-POTATO-PAID-001", valId: "SEEDVAL004", method: "BKASH", daysAgo: 12 },
    { key: "order-rice-failed", batchKey: "rice-naogaon", quantityKg: 20, status: "failed", paymentStatus: "failed", tranId: "SEED-RICE-FAILED-001", valId: "SEEDVAL005", method: "BKASH", daysAgo: 4 },
  ] as const;

  console.log("Seeding orders/payments...");
  for (const o of orderDefs) {
    const batch = batchDocs[o.batchKey];
    if (!batch) throw new Error(`Missing batch for order ${o.key}`);
    const totalAmount = o.quantityKg * Number(batch.pricePerKg) + Number(batch.deliveryCharge);
    const createdAt = new Date(Date.now() - o.daysAgo * 24 * 60 * 60 * 1000);

    const order = await OrderModel.findOneAndUpdate(
      { tranId: o.tranId },
      {
        $set: {
          batchId: batch._id,
          batchTitle: batch.title,
          cropName: batch.cropName,
          image: batch.image,
          harvestDate: batch.harvestDate,
          operatorEmail: batch.operatorEmail,
          farmName: batch.farmName,
          buyerName: buyer.name,
          buyerEmail: buyer.email,
          buyerPhone: buyer.phone,
          deliveryAddress: buyer.address,
          deliveryDistrict: buyer.district,
          quantityKg: o.quantityKg,
          pricePerKg: Number(batch.pricePerKg),
          deliveryCharge: Number(batch.deliveryCharge),
          totalAmount,
          status: o.status,
          paymentStatus: o.paymentStatus,
          tranId: o.tranId,
          updatedAt: createdAt,
        },
        $setOnInsert: { createdAt },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    const paymentStatus = o.paymentStatus === "paid" ? "VALID" : "FAILED";
    await PaymentModel.findOneAndUpdate(
      { tranId: o.tranId },
      {
        $set: {
          orderId: order._id,
          tranId: o.tranId,
          valId: o.valId,
          amount: totalAmount,
          status: paymentStatus,
          currency: "BDT",
          method: o.method,
          gatewayResponse: { seed: true, note: "Seeded record for demo/testing" },
          buyerEmail: buyer.email,
          operatorEmail: batch.operatorEmail,
          batchId: batch._id,
          cropName: batch.cropName,
          updatedAt: createdAt,
        },
        $setOnInsert: { createdAt },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    console.log(`  order: ${o.status}/${o.paymentStatus} ${o.tranId}`);
  }

  console.log("");
  console.log("Seed complete.");
  console.log("Seeded accounts (local demo defaults):");
  console.log("  Admin:    admin@krishihaat.local / Admin@123   (or ADMIN_EMAIL/ADMIN_PASSWORD from env)");
  console.log("  Operator: operator.rahim@krishihaat.local / Operator@123 (verified)");
  console.log("  Operator: operator.fatema@krishihaat.local / Operator@123 (verified)");
  console.log("  Buyer:    buyer.nadia@krishihaat.local / Buyer@123");
  console.log("");
  console.log("NOTE: Local seed credentials only. Do not commit real secrets. Change passwords for any shared environment.");
}

main()
  .then(async () => {
    await mongoose.disconnect();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Seed failed:", err instanceof Error ? err.message : err);
    await mongoose.disconnect().catch(() => undefined);
    process.exit(1);
  });
