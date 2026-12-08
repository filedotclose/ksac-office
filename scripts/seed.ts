import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import path from "path";
import dns from "dns";
import { fileURLToPath } from "url";
import User from "../models/User";
import DepartmentConfig from "../models/DepartmentConfig";
import EventProposal from "../models/EventProposal";
import { getAllocatedRoomForSociety } from "../lib/ksacSocieties";

try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (e) {
  // ignore
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, "../.env.local") });
dotenv.config({ path: path.join(__dirname, "../.env") });

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/ksac_office";

interface RawLeader {
  society: string;
  position: "President" | "Vice-President";
  name: string;
  rollNo: string;
  gender: "M" | "F";
}

const SOCIETY_MEMBERS_RAW: RawLeader[] = [
  // 1. KIIT Intl. Student Society
  { society: "KIIT Intl. Student Society", position: "President", name: "Sumit Deshpande", rollNo: "25114012", gender: "M" },
  { society: "KIIT Intl. Student Society", position: "President", name: "Pramity Majumder", rollNo: "23053408", gender: "F" },
  { society: "KIIT Intl. Student Society", position: "President", name: "Nibedak Adhikari", rollNo: "23053701", gender: "M" },
  { society: "KIIT Intl. Student Society", position: "Vice-President", name: "Vaibhav pandey", rollNo: "24052496", gender: "M" },
  { society: "KIIT Intl. Student Society", position: "Vice-President", name: "Tabeth Matengo", rollNo: "24052717", gender: "F" },
  { society: "KIIT Intl. Student Society", position: "Vice-President", name: "Jacob Mugadza", rollNo: "2401097", gender: "M" },
  { society: "KIIT Intl. Student Society", position: "Vice-President", name: "Siddharth Tripathy", rollNo: "2405309", gender: "M" },

  // 2. KIIT Film Society
  { society: "KIIT Film Society", position: "President", name: "Suryansh Das", rollNo: "23051959", gender: "M" },
  { society: "KIIT Film Society", position: "President", name: "Prachi Singh", rollNo: "2306123", gender: "F" },
  { society: "KIIT Film Society", position: "Vice-President", name: "Avinash Thakur", rollNo: "24158049", gender: "M" },
  { society: "KIIT Film Society", position: "Vice-President", name: "Shivanshu Agarwal", rollNo: "24051050", gender: "M" },
  { society: "KIIT Film Society", position: "Vice-President", name: "Shaaz Aryan", rollNo: "2405762", gender: "M" },
  { society: "KIIT Film Society", position: "Vice-President", name: "Priyanshu Chatterjee", rollNo: "24155265", gender: "M" },

  // 3. Kalakaar
  { society: "Kalakaar", position: "President", name: "Priyanshu Kumar", rollNo: "2304106", gender: "M" },
  { society: "Kalakaar", position: "President", name: "Ritwika Agarwala", rollNo: "23051210", gender: "F" },
  { society: "Kalakaar", position: "President", name: "Abhijeet Kumar", rollNo: "23052127", gender: "M" },
  { society: "Kalakaar", position: "President", name: "Camellia Dutta", rollNo: "2382037", gender: "F" },
  { society: "Kalakaar", position: "Vice-President", name: "Sandeep Kumar", rollNo: "24051652", gender: "M" },
  { society: "Kalakaar", position: "Vice-President", name: "Mridul Krishna Trivedi", rollNo: "24051184", gender: "M" },
  { society: "Kalakaar", position: "Vice-President", name: "NEESTHA RATH", rollNo: "2405133", gender: "F" },
  { society: "Kalakaar", position: "Vice-President", name: "Kshitij Chauhan", rollNo: "24051105", gender: "M" },
  { society: "Kalakaar", position: "Vice-President", name: "Pranjal Rai", rollNo: "2475034", gender: "M" },

  // 4. TEDx KIIT University
  { society: "TEDx KIIT University", position: "President", name: "Avinash Sahebrao Bhamare", rollNo: "23051980", gender: "M" },
  { society: "TEDx KIIT University", position: "President", name: "Nadia Samreen", rollNo: "2330312", gender: "F" },
  { society: "TEDx KIIT University", position: "Vice-President", name: "Shreya", rollNo: "2405905", gender: "F" },
  { society: "TEDx KIIT University", position: "Vice-President", name: "Manya Malik", rollNo: "24158062", gender: "F" },
  { society: "TEDx KIIT University", position: "Vice-President", name: "Chitranshi Gupta", rollNo: "24155463", gender: "F" },

  // 5. KSHITIJ
  { society: "KSHITIJ", position: "President", name: "Akshat Sinha", rollNo: "2305003", gender: "M" },
  { society: "KSHITIJ", position: "Vice-President", name: "Adriyaman Bhattacharyya", rollNo: "2576013", gender: "M" },

  // 6. Kronicle
  { society: "Kronicle", position: "President", name: "Anshuman Banerjee", rollNo: "23051576", gender: "M" },
  { society: "Kronicle", position: "President", name: "Rajat Mukherjee", rollNo: "23053066", gender: "M" },
  { society: "Kronicle", position: "Vice-President", name: "Alitiya Choudhuri", rollNo: "2405931", gender: "F" },
  { society: "Kronicle", position: "Vice-President", name: "Ayetri Chakrabarti", rollNo: "24155981", gender: "F" },
  { society: "Kronicle", position: "Vice-President", name: "Debarghya Mazumder", rollNo: "2405006", gender: "M" },

  // 7. Kraya & Kuber
  { society: "Kraya & Kuber", position: "President", name: "Tilakraj Yadav", rollNo: "23052608", gender: "M" },
  { society: "Kraya & Kuber", position: "President", name: "Abhishek Kumar", rollNo: "2330058", gender: "M" },
  { society: "Kraya & Kuber", position: "President", name: "Mayur Gupta", rollNo: "23053349", gender: "M" },
  { society: "Kraya & Kuber", position: "Vice-President", name: "ROSHMITA PAUL", rollNo: "2476160", gender: "F" },
  { society: "Kraya & Kuber", position: "Vice-President", name: "Eshaan Chatterjee", rollNo: "2576079", gender: "M" },
  { society: "Kraya & Kuber", position: "Vice-President", name: "Asmita Hajra", rollNo: "2405187", gender: "F" },

  // 8. Kraftovity
  { society: "Kraftovity", position: "President", name: "Ayush Dash", rollNo: "2328012", gender: "M" },
  { society: "Kraftovity", position: "President", name: "Shaivi Pandey", rollNo: "23052997", gender: "F" },
  { society: "Kraftovity", position: "Vice-President", name: "Farhan Khan", rollNo: "24052344", gender: "M" },
  { society: "Kraftovity", position: "Vice-President", name: "Subhajeet Mishra", rollNo: "24162016", gender: "M" },
  { society: "Kraftovity", position: "Vice-President", name: "Aditya", rollNo: "24051679", gender: "M" },
  { society: "Kraftovity", position: "Vice-President", name: "Soumyadip Maity", rollNo: "24051514", gender: "M" },

  // 9. KORUS
  { society: "KORUS", position: "President", name: "Shaurya Amit Srivastava", rollNo: "2330448", gender: "M" },
  { society: "KORUS", position: "President", name: "Siddhant Kumar Jha", rollNo: "2329154", gender: "M" },
  { society: "KORUS", position: "President", name: "Sanusmita Mahapatra", rollNo: "2305649", gender: "F" },
  { society: "KORUS", position: "President", name: "Brhadyuti Bhattacharjee", rollNo: "23052567", gender: "M" },
  { society: "KORUS", position: "President", name: "Krishi Jaiswal", rollNo: "2330308", gender: "F" },
  { society: "KORUS", position: "Vice-President", name: "Astriti Chowdhary", rollNo: "2460064", gender: "F" },
  { society: "KORUS", position: "Vice-President", name: "Ashirbad Mohanty", rollNo: "24155688", gender: "M" },
  { society: "KORUS", position: "Vice-President", name: "Prabin Kumar Bal", rollNo: "2429020", gender: "M" },
  { society: "KORUS", position: "Vice-President", name: "Dipanjan Chakraborty", rollNo: "2405428", gender: "M" },
  { society: "KORUS", position: "Vice-President", name: "SAI SWARUP MISHRA", rollNo: "24158073", gender: "M" },

  // 10. Khwahishein
  { society: "Khwahishein", position: "President", name: "Chakshu Dadhich", rollNo: "2305211", gender: "M" },
  { society: "Khwahishein", position: "President", name: "Vidhi Vanshita Jha", rollNo: "23051232", gender: "F" },
  { society: "Khwahishein", position: "Vice-President", name: "Anuj Kumar Pathak", rollNo: "2430149", gender: "M" },
  { society: "Khwahishein", position: "Vice-President", name: "Astha Singh", rollNo: "24155237", gender: "F" },

  // 11. Keurig
  { society: "Keurig", position: "President", name: "Saket Kumar", rollNo: "2330257", gender: "M" },
  { society: "Keurig", position: "President", name: "SIBA SANKAR NAYAK", rollNo: "23053322", gender: "M" },
  { society: "Keurig", position: "Vice-President", name: "Vritaant Bajaj", rollNo: "24051074", gender: "M" },
  { society: "Keurig", position: "Vice-President", name: "Nilanjana Jana", rollNo: "24051187", gender: "F" },
  { society: "Keurig", position: "Vice-President", name: "Amulya Aryan", rollNo: "24051758", gender: "M" },

  // 12. Kalliope
  { society: "Kalliope", position: "President", name: "Umang Kedia", rollNo: "2360194", gender: "M" },
  { society: "Kalliope", position: "President", name: "Maneshna Choudhary", rollNo: "2305942", gender: "F" },
  { society: "Kalliope", position: "President", name: "Sampreet Sarkar", rollNo: "23051945", gender: "M" },
  { society: "Kalliope", position: "Vice-President", name: "Atreyo Dutta", rollNo: "2405041", gender: "M" },
  { society: "Kalliope", position: "Vice-President", name: "Pranav kumar", rollNo: "2405674", gender: "M" },
  { society: "Kalliope", position: "Vice-President", name: "Samarth Sharma", rollNo: "23052349", gender: "M" },
  { society: "Kalliope", position: "Vice-President", name: "Jaya Sharma", rollNo: "24051555", gender: "F" },

  // 13. KAEWS
  { society: "KAEWS", position: "President", name: "Samir Singh", rollNo: "2328117", gender: "M" },
  { society: "KAEWS", position: "President", name: "Debesh Prasad Dash", rollNo: "2346048", gender: "M" },
  { society: "KAEWS", position: "Vice-President", name: "Yubaraj Jena", rollNo: "24116010", gender: "M" },
  { society: "KAEWS", position: "Vice-President", name: "Sreeja Dash", rollNo: "2360162", gender: "F" },

  // 14. ENACTUS KISS-KIIT
  { society: "ENACTUS KISS-KIIT", position: "President", name: "Dhruv Saxena", rollNo: "23051742", gender: "M" },
  { society: "ENACTUS KISS-KIIT", position: "Vice-President", name: "Sumeet Dalai", rollNo: "24052512", gender: "M" },
  { society: "ENACTUS KISS-KIIT", position: "Vice-President", name: "Anusha Singh", rollNo: "24051686", gender: "F" },

  // 15. Kamakshi & HeForShe
  { society: "Kamakshi & HeForShe", position: "President", name: "Rajashree Ghosh", rollNo: "2383085", gender: "F" },
  { society: "Kamakshi & HeForShe", position: "President", name: "Anand Jadon", rollNo: "2305005", gender: "M" },
  { society: "Kamakshi & HeForShe", position: "Vice-President", name: "Aanya Sinha", rollNo: "24155373", gender: "F" },
  { society: "Kamakshi & HeForShe", position: "Vice-President", name: "Nandini", rollNo: "2460128", gender: "F" },
  { society: "Kamakshi & HeForShe", position: "Vice-President", name: "Krishna Agarwal", rollNo: "2406035", gender: "F" },

  // 16. SPIC MACAY
  { society: "SPIC MACAY", position: "President", name: "Aarush Dev", rollNo: "23053686", gender: "M" },
  { society: "SPIC MACAY", position: "President", name: "Sohini Mukherjee", rollNo: "23116024", gender: "F" },
  { society: "SPIC MACAY", position: "Vice-President", name: "Souhridh Niyogi", rollNo: "2404063", gender: "M" },
  { society: "SPIC MACAY", position: "Vice-President", name: "Shubham Mitra", rollNo: "24051741", gender: "M" },

  // 17. Qutopia
  { society: "Qutopia", position: "President", name: "Sachin Kumar Arya", rollNo: "23051291", gender: "M" },
  { society: "Qutopia", position: "President", name: "Ashish Kalyan Pattanayak", rollNo: "23052470", gender: "M" },
  { society: "Qutopia", position: "President", name: "Tanya Singh", rollNo: "23051310", gender: "F" },
  { society: "Qutopia", position: "Vice-President", name: "Shreya Jangra", rollNo: "24051349", gender: "F" },
  { society: "Qutopia", position: "Vice-President", name: "UDIT PANDYA", rollNo: "24052046", gender: "M" },
  { society: "Qutopia", position: "Vice-President", name: "Manish Sahu", rollNo: "24051633", gender: "M" },

  // 18. Kreative Eye
  { society: "Kreative Eye", position: "President", name: "Kumar Parth", rollNo: "23051025", gender: "M" },
  { society: "Kreative Eye", position: "President", name: "Sairam Rath", rollNo: "2474007", gender: "M" },
  { society: "Kreative Eye", position: "President", name: "Aditya Shukla", rollNo: "2302006", gender: "M" },
  { society: "Kreative Eye", position: "Vice-President", name: "Dhruv Gandhi", rollNo: "24052002", gender: "M" },
  { society: "Kreative Eye", position: "Vice-President", name: "Ayaan Asad", rollNo: "24158005", gender: "M" },
  { society: "Kreative Eye", position: "Vice-President", name: "Satwik Kumar Panda", rollNo: "24052662", gender: "M" },
  { society: "Kreative Eye", position: "Vice-President", name: "Taurin Das", rollNo: "2405990", gender: "M" },

  // 19. KIIT Wordsmith
  { society: "KIIT Wordsmith", position: "President", name: "Shinjon Maitra", rollNo: "2325020", gender: "M" },
  { society: "KIIT Wordsmith", position: "Vice-President", name: "Pranay Singh", rollNo: "24051790", gender: "M" },
  { society: "KIIT Wordsmith", position: "Vice-President", name: "Aanya Poddar", rollNo: "2460003", gender: "F" },
  { society: "KIIT Wordsmith", position: "Vice-President", name: "Ashmit Avash", rollNo: "2430089", gender: "M" },

  // 20. KIIT INT- MUN Society
  { society: "KIIT INT- MUN Society", position: "President", name: "Daksh Jain", rollNo: "23053120", gender: "M" },
  { society: "KIIT INT- MUN Society", position: "Vice-President", name: "Sana Yusuf", rollNo: "24051344", gender: "F" },
  { society: "KIIT INT- MUN Society", position: "Vice-President", name: "Prarthana simon", rollNo: "24155410", gender: "F" },
  { society: "KIIT INT- MUN Society", position: "Vice-President", name: "Snigdha Mishra", rollNo: "24155283", gender: "F" },

  // 21. Khwaab
  { society: "Khwaab", position: "President", name: "Debadutta Samal", rollNo: "2301012", gender: "M" },
  { society: "Khwaab", position: "President", name: "Kashish Choudhary", rollNo: "23111017", gender: "F" },
  { society: "Khwaab", position: "President", name: "Disha Giria", rollNo: "23052484", gender: "F" },
  { society: "Khwaab", position: "President", name: "Md. Asjad Tayab", rollNo: "2307034", gender: "M" },
  { society: "Khwaab", position: "Vice-President", name: "Pranobindu Pattnayak", rollNo: "2475105", gender: "M" },
  { society: "Khwaab", position: "Vice-President", name: "Anwesha Dutta", rollNo: "2401005", gender: "F" },
  { society: "Khwaab", position: "Vice-President", name: "Manav Sharma", rollNo: "24155030", gender: "M" },
  { society: "Khwaab", position: "Vice-President", name: "Debashis Sahoo", rollNo: "24155624", gender: "M" },
  { society: "Khwaab", position: "Vice-President", name: "Raghwendra Pratap Singh", rollNo: "2405826", gender: "M" },

  // 22. Kimaya
  { society: "Kimaya", position: "President", name: "Darshani Sharma", rollNo: "2380081", gender: "F" },
  { society: "Kimaya", position: "Vice-President", name: "Rajanya Som", rollNo: "2480188", gender: "F" },
  { society: "Kimaya", position: "Vice-President", name: "BISWAJEET MOHAPATRA", rollNo: "24051402", gender: "M" },

  // 23. Kzarshion
  { society: "Kzarshion", position: "President", name: "Siddharth Tiwari", rollNo: "2329155", gender: "M" },
  { society: "Kzarshion", position: "President", name: "Snehashree Priyadarshini", rollNo: "2377034", gender: "F" },
  { society: "Kzarshion", position: "President", name: "Harsh Dixit", rollNo: "2330161", gender: "M" },
  { society: "Kzarshion", position: "President", name: "Abhijeet Burnwal", rollNo: "2306371", gender: "M" },
  { society: "Kzarshion", position: "Vice-President", name: "Satya Subham Sahu", rollNo: "2484009", gender: "M" },
  { society: "Kzarshion", position: "Vice-President", name: "Tanya", rollNo: "2405170", gender: "F" },
  { society: "Kzarshion", position: "Vice-President", name: "Anushruti Das", rollNo: "2460041", gender: "F" },
  { society: "Kzarshion", position: "Vice-President", name: "Sai Arpit Panda", rollNo: "2405145", gender: "M" },

  // 24. IOT
  { society: "IOT", position: "President", name: "Priyanshu De", rollNo: "2306127", gender: "M" },
  { society: "IOT", position: "Vice-President", name: "Chunchayanika Uday Singh", rollNo: "24052074", gender: "F" },
  { society: "IOT", position: "Vice-President", name: "Sumedha Gunturi", rollNo: "2405198", gender: "F" },

  // 25. K - 1000
  { society: "K - 1000", position: "President", name: "Sourav Basak", rollNo: "23053400", gender: "M" },
  { society: "K - 1000", position: "President", name: "Kumari Shreshtha", rollNo: "2330443", gender: "F" },
  { society: "K - 1000", position: "President", name: "Soumyadeep Kundu", rollNo: "2305820", gender: "M" },
  { society: "K - 1000", position: "Vice-President", name: "Gargie Chandra", rollNo: "2404100", gender: "F" },
  { society: "K - 1000", position: "Vice-President", name: "Vansh Pratap Singh", rollNo: "241551058", gender: "M" },

  // 26. FED
  { society: "FED", position: "President", name: "Kallol Roy", rollNo: "2328022", gender: "M" },
  { society: "FED", position: "Vice-President", name: "Sahil Sharma", rollNo: "24162013", gender: "M" },
  { society: "FED", position: "Vice-President", name: "Tejas Raj", rollNo: "2405315", gender: "M" },

  // 27. Cyber Vault
  { society: "Cyber Vault", position: "President", name: "Kislaya Srivastava", rollNo: "2306202", gender: "M" },
  { society: "Cyber Vault", position: "Vice-President", name: "Rohan Chatterjee", rollNo: "24155866", gender: "M" },
  { society: "Cyber Vault", position: "Vice-President", name: "Tasarun Nasreen", rollNo: "24158097", gender: "F" },

  // 28. KIIT Electrical Society
  { society: "KIIT Electrical Society", position: "President", name: "Mimansha Tiwari", rollNo: "2330382", gender: "F" },
  { society: "KIIT Electrical Society", position: "President", name: "Sujal Krishna", rollNo: "2330412", gender: "M" },
  { society: "KIIT Electrical Society", position: "Vice-President", name: "Ayush Kumar", rollNo: "2401071", gender: "M" },
  { society: "KIIT Electrical Society", position: "Vice-President", name: "Jaya Kumari", rollNo: "2401008", gender: "F" },
  { society: "KIIT Electrical Society", position: "Vice-President", name: "Dattaraya Sahoo", rollNo: "2404025", gender: "M" },

  // 29. KIIT Robotics Society
  { society: "KIIT Robotics Society", position: "President", name: "Bitopan Nath", rollNo: "2330155", gender: "M" },
  { society: "KIIT Robotics Society", position: "President", name: "Prangshu Saikia", rollNo: "2330246", gender: "M" },
  { society: "KIIT Robotics Society", position: "President", name: "Abhishek Kumar", rollNo: "2330058", gender: "M" },
  { society: "KIIT Robotics Society", position: "Vice-President", name: "Urni Mukherjee", rollNo: "2405397", gender: "F" },
  { society: "KIIT Robotics Society", position: "Vice-President", name: "Ira Ratan Vatsyayan", rollNo: "24155540", gender: "F" },
  { society: "KIIT Robotics Society", position: "Vice-President", name: "Abhishek Dhal", rollNo: "2405327", gender: "M" },
  { society: "KIIT Robotics Society", position: "Vice-President", name: "Karan Kumar Mohapatra", rollNo: "2504802", gender: "M" },
  { society: "KIIT Robotics Society", position: "Vice-President", name: "Shridipa Dhar", rollNo: "24155280", gender: "F" },

  // 30. Konnexions
  { society: "Konnexions", position: "President", name: "Supreet Kumar Patel", rollNo: "2329074", gender: "M" },
  { society: "Konnexions", position: "President", name: "Asmita Srivastava", rollNo: "23052551", gender: "F" },
  { society: "Konnexions", position: "Vice-President", name: "Savvy Jatrana", rollNo: "24051046", gender: "F" },
  { society: "Konnexions", position: "Vice-President", name: "Aditya Sinha", rollNo: "2430075", gender: "M" },

  // 31. KIIT Society For Civil Engineers
  { society: "KIIT Society For Civil Engineers", position: "President", name: "Prince Kumar", rollNo: "2301032", gender: "M" },
  { society: "KIIT Society For Civil Engineers", position: "President", name: "Abhijit Manasingh", rollNo: "2301002", gender: "M" },
  { society: "KIIT Society For Civil Engineers", position: "Vice-President", name: "Rishi Raj", rollNo: "2401071", gender: "M" },
  { society: "KIIT Society For Civil Engineers", position: "Vice-President", name: "Ateet Suna", rollNo: "2401008", gender: "M" },
];

const KP_HOSTELS = [
  "KP-7A", "KP-7B", "KP-6", "KP-10", "KP-14", "KP-15", "KP-1", "KP-2", "KP-5", "KP-8", "KP-9", "KP-11", "KP-12"
];

const QC_HOSTELS = [
  "QC-1", "QC-2", "QC-3", "QC-4", "QC-5", "QC-6", "QC-7", "QC-8", "QC-9", "QC-10", "QC-11"
];

async function seed() {
  console.log("Connecting to MongoDB:", MONGODB_URI);
  await mongoose.connect(MONGODB_URI);

  await DepartmentConfig.collection.dropIndex("categoryKey_1").catch(() => null);
  await DepartmentConfig.syncIndexes().catch(() => null);
  await DepartmentConfig.deleteMany({ ownerEmail: { $exists: false } });
  console.log("Department Directory ready (per-login isolated mode).");

  const passwordHash = await bcrypt.hash("password123", 10);

  // Clean legacy -ALIAS and deprecated warden records
  await User.deleteMany({
    $or: [{ rollNo: /-ALIAS$/ }, { email: "warden@kiit.ac.in" }],
  });

  // 1. Superadmin
  const superadmin = await User.findOneAndUpdate(
    { email: "superadmin@kiit.ac.in" },
    {
      name: "System Superadmin",
      email: "superadmin@kiit.ac.in",
      rollNo: "SUPADM01",
      passwordHash,
      role: "superadmin",
      position: "Superadmin",
      hostel: "KIIT Central Admin",
      isSocietyLead: false,
      assignedSocieties: [],
      tokenVersion: 0,
    },
    { upsert: true, returnDocument: "after" }
  );
  console.log("Superadmin seeded:", superadmin.email);

  // 2. Wing Deans + Legacy Dean KSAC
  const deansToSeed = [
    {
      name: "Dr. Jyotin Kumar Das",
      email: "deanksac@kiit.ac.in",
      rollNo: "EMP-DEAN-01",
      deanWing: "ALL" as const,
      position: "Dean KSAC",
    },
    {
      name: "Dean Technical Wing, KSAC",
      email: "deantech@kiit.ac.in",
      rollNo: "EMP-DEAN-TECH",
      deanWing: "TECHNICAL" as const,
      position: "Dean KSAC (Technical)",
    },
    {
      name: "Dean Non-Technical Wing, KSAC",
      email: "deannontech@kiit.ac.in",
      rollNo: "EMP-DEAN-NONTECH",
      deanWing: "NON_TECHNICAL" as const,
      position: "Dean KSAC (Non-Technical)",
    },
  ];
  for (const d of deansToSeed) {
    const seededDean = await User.findOneAndUpdate(
      { email: d.email },
      {
        ...d,
        passwordHash,
        role: "dean",
        hostel: "KSAC Central",
        isSocietyLead: false,
        assignedSocieties: [],
        tokenVersion: 0,
      },
      { upsert: true, returnDocument: "after" }
    );
    console.log("Dean KSAC seeded:", seededDean.email, `(${d.deanWing})`);
  }

  // 3. KSAC Admin
  const ksacAdmin = await User.findOneAndUpdate(
    { email: "ksacadmin@kiit.ac.in" },
    {
      name: "KSAC Office Administrator",
      email: "ksacadmin@kiit.ac.in",
      rollNo: "KSACADM01",
      passwordHash,
      role: "ksac_admin",
      position: "KSAC Admin",
      hostel: "KSAC Central",
      isSocietyLead: false,
      assignedSocieties: [],
      tokenVersion: 0,
    },
    { upsert: true, returnDocument: "after" }
  );
  console.log("KSAC Admin seeded:", ksacAdmin.email);

  // 4. Faculty In-Charge (FIC) — 1 society max per FIC, multiple FICs allowed per society
  const fics = [
    {
      name: "Prof. Ajit Kumar Payas",
      email: "ajitkumarpayastfcs@kiit.ac.in",
      rollNo: "EMP-FIC-FILM-01",
      role: "fic",
      position: "Faculty In-Charge",
      department: "School of Film & Media Sciences",
      society: "KIIT Film Society",
      assignedSocieties: ["KIIT Film Society"],
      isSocietyLead: false,
      passwordHash,
      tokenVersion: 0,
    },
    {
      name: "Dr. Siddharth Swarup Rautaray",
      email: "fic.cse@kiit.ac.in",
      rollNo: "EMP-FIC-FILM-02",
      role: "fic",
      position: "Faculty In-Charge",
      department: "School of Computer Engineering",
      society: "KIIT Film Society",
      assignedSocieties: ["KIIT Film Society"],
      isSocietyLead: false,
      passwordHash,
      tokenVersion: 0,
    },
    {
      name: "Prof. Kalakaar Faculty Mentor",
      email: "fic.kalakaar@kiit.ac.in",
      rollNo: "EMP-FIC-KAL-01",
      role: "fic",
      position: "Faculty In-Charge",
      department: "School of Performing Arts",
      society: "Kalakaar",
      assignedSocieties: ["Kalakaar"],
      isSocietyLead: false,
      passwordHash,
      tokenVersion: 0,
    },
  ];

  for (const fic of fics) {
    await User.findOneAndUpdate(
      { email: fic.email },
      { $set: fic },
      { upsert: true, returnDocument: "after" }
    );
    console.log(`FIC seeded: ${fic.email} -> ${fic.assignedSocieties[0]}`);
  }

  // 4. Consolidate and Bulk Upsert Society Presidents & VPs with College Email IDs
  const consolidatedMap: Map<string, any> = new Map();
  let kpIdx = 0;
  let qcIdx = 0;

  for (const m of SOCIETY_MEMBERS_RAW) {
    const rollNo = m.rollNo.trim();
    const allocatedRoom = getAllocatedRoomForSociety(m.society);
    const existing = consolidatedMap.get(rollNo);

    let assignedHostel = "";
    if (m.gender === "F") {
      assignedHostel = QC_HOSTELS[qcIdx % QC_HOSTELS.length];
      qcIdx++;
    } else {
      assignedHostel = KP_HOSTELS[kpIdx % KP_HOSTELS.length];
      kpIdx++;
    }

    if (existing) {
      existing.societyPositions.push({
        society: m.society,
        position: m.position,
        allocatedRoom,
      });
    } else {
      consolidatedMap.set(rollNo, {
        name: m.name.trim(),
        rollNo,
        email: `${rollNo.toLowerCase()}@kiit.ac.in`,
        role: "student",
        hostel: assignedHostel,
        isSocietyLead: true,
        society: m.society,
        position: m.position,
        allocatedRoom,
        societyPositions: [
          {
            society: m.society,
            position: m.position,
            allocatedRoom,
          },
        ],
        passwordHash,
        tokenVersion: 0,
      });
    }
  }

  const userOps = Array.from(consolidatedMap.values()).map((lead) => ({
    updateOne: {
      filter: { rollNo: lead.rollNo },
      update: { $set: lead },
      upsert: true,
    },
  }));

  await User.bulkWrite(userOps);
  console.log(`Bulk seeded ${userOps.length} Society Presidents & Vice-Presidents with college email IDs.`);

  // 5. General Students from KSAC Gatepass
  const generalStudents = [
    {
      name: "Aryan Sharma",
      rollNo: "21051234",
      email: "21051234@kiit.ac.in",
      role: "student",
      hostel: "KP-7A",
      isSocietyLead: false,
      society: "General Student Body",
      position: "Student",
      passwordHash,
    },
    {
      name: "Rohan Verma",
      rollNo: "22059999",
      email: "22059999@kiit.ac.in",
      role: "student",
      hostel: "KP-6",
      isSocietyLead: false,
      society: "General Student Body",
      position: "Student",
      passwordHash,
    },
    {
      name: "Ananya Mishra",
      rollNo: "23058888",
      email: "23058888@kiit.ac.in",
      role: "student",
      hostel: "QC-2",
      isSocietyLead: false,
      society: "General Student Body",
      position: "Student",
      passwordHash,
    },
    {
      name: "Kavya Patel (Day Scholar)",
      rollNo: "24057777",
      email: "24057777@kiit.ac.in",
      role: "student",
      hostel: "N/A",
      isSocietyLead: false,
      society: "General Student Body",
      position: "Student",
      passwordHash,
    },
  ];

  for (const s of generalStudents) {
    await User.findOneAndUpdate(
      { rollNo: s.rollNo },
      { $set: s },
      { upsert: true, returnDocument: "after" }
    );
    console.log(`Seeded student: ${s.email} (${s.name})`);
  }

  // 6. Seed Sample Approved Event Proposal (Visible to all students in Attendee Mode)
  const filmPresident = await User.findOne({ rollNo: "23051959" });
  if (filmPresident) {
    await EventProposal.findOneAndUpdate(
      { eventName: "Chitram 2026: National Student Short Film Festival" },
      {
        studentId: filmPresident._id,
        studentName: filmPresident.name,
        studentRollNo: filmPresident.rollNo,
        society: "KIIT Film Society",
        societyFullName: "KIIT Film Society (KSAC)",
        position: "President",
        eventName: "Chitram 2026: National Student Short Film Festival",
        tagline: "Celebrating Indie Student Filmmakers Across Indian Universities",
        eventMode: "HYBRID",
        startDate: "2026-11-14",
        endDate: "2026-11-16",
        dateDisplay: "14th to 16th November 2026",
        submissionDate: "2026-10-10",
        venueCampus: "Campus 6 Auditorium & Campus 25 KSAC",
        ocHeadcount: 40,
        expectedParticipants: 450,
        background: "Annual pan-India student cinema festival highlighting short film screenings, director masterclasses, screenwriting workshops, and panel discussions on digital cinematography.",
        summary: "Three-day university film conclave featuring student competition categories in fiction, documentary, and experimental films.",
        status: "APPROVED",
        budgetTotal: 185000,
        budgetInWords: "One Lakh Eighty-Five Thousand Rupees Only",
        budgetItems: [
          { slNo: 1, particulars: "Auditorium Sound & 4K DCP Projector Rental", quantity: "3 Days", unitPrice: "35000", totalCost: 105000, category: "TECHNICAL" },
          { slNo: 2, particulars: "Memento, Certificates & Awards for Jury Winners", quantity: "25 Sets", unitPrice: "1600", totalCost: 40000, category: "FELICITATION" },
          { slNo: 3, particulars: "Stage Backdrop & Entrance Gates (Campus 6)", quantity: "4 Units", unitPrice: "10000", totalCost: 40000, category: "MARKETING" },
        ],
        subEvents: [
          { name: "Inaugural Screening & Red Carpet", dayLabel: "Day 1", date: "2026-11-14", timings: "10:00 AM - 01:00 PM", description: "Inauguration by Dean KSAC followed by opening feature film screening." },
          { name: "Student Competition Screenings & Masterclass", dayLabel: "Day 2", date: "2026-11-15", timings: "10:00 AM - 05:00 PM", description: "Screening of 15 shortlisted short films followed by director Q&A." },
          { name: "Grand Finale & Award Ceremony", dayLabel: "Day 3", date: "2026-11-16", timings: "04:00 PM - 07:30 PM", description: "Valedictory session, jury felicitation and trophy distribution." },
        ],
        guidelines: {
          participantsYear: "All Undergraduate & Postgraduate Students",
          eligibility: "Open to all verified college and university students with valid student ID.",
          teamSize: "Individual or crew up to 6 members",
          advancementRules: "Top 15 short films evaluated by industry jury.",
          extraNotes: "Attendance is tracked through KSAC gatepass.",
        },
      },
      { upsert: true, returnDocument: "after" }
    );
    console.log("Sample approved event seeded for student attendee portal.");
  }

  console.log("Seeding complete! 6 RBAC roles active (Password: password123):");
  console.log("  Superadmin: superadmin@kiit.ac.in");
  console.log("  Dean KSAC: deanksac@kiit.ac.in");
  console.log("  KSAC Admin: ksacadmin@kiit.ac.in");
  console.log("  FIC (KIIT Film Society): ajitkumarpayastfcs@kiit.ac.in, fic.cse@kiit.ac.in");
  console.log("  FIC (Kalakaar): fic.kalakaar@kiit.ac.in");
  console.log("  Film President: 23051959@kiit.ac.in (Suryansh Das)");
  console.log("  Film Vice-President: 24051050@kiit.ac.in (Shivanshu Agarwal)");
  console.log("  Kalakaar President: 2304106@kiit.ac.in (Priyanshu Kumar)");
  console.log("  General Student: 21051234@kiit.ac.in (Aryan Sharma)");

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
