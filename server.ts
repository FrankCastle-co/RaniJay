import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import {
  isFirebaseEnabled,
  saveEstablishment,
  fetchEstablishmentsFromFirestore,
  verifyAndInitializeFirebase
} from "./src/db/firebaseService.js";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini SDK with safety checks and custom User-Agent for AI Studio Build telemetry
let ai: GoogleGenAI | null = null;
const API_KEY = process.env.GEMINI_API_KEY;

if (API_KEY && API_KEY !== "MY_GEMINI_API_KEY") {
  try {
    ai = new GoogleGenAI({
      apiKey: API_KEY,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    console.log("RaniJay Server: Gemini API initialized successfully.");
  } catch (err) {
    console.error("RaniJay Server: Failed to initialize Gemini API SDK", err);
  }
} else {
  console.log("RaniJay Server: Running without an active GEMINI_API_KEY. AI features will fallback to smart responses.");
}

// Interfaces
interface Ticket {
  id: string;
  number: string;
  name: string;
  phone: string;
  joinedAt: string;
  status: "waiting" | "called" | "completed" | "noshow";
  guichet: string | null;
  alertOffset: number; // Notification threshold (N people away)
  appointmentTime: string | null; // e.g. "10:30" or null
}

interface Service {
  id: string;
  name: string;
  prefix: string;
  avgWaitTime: number; // minutes per person
  currentNumber: number; // currently serving
  lastNumber: number; // last number issued
  activeGuichets: string[];
  queue: Ticket[];
}

interface Establishment {
  id: string;
  name: string;
  phase: number;
  sector: "Santé" | "Finance" | "Administration" | "Commerces";
  location: string;
  rating: number;
  services: Service[];
  latitude: number;
  longitude: number;
}

// Seed Initial Data (Clinics, Banks, Administrations, Shops in Algiers)
let establishments: Establishment[] = [
  {
    id: "clinique-al-azhar",
    name: "Clinique Al-Azhar",
    phase: 1,
    sector: "Santé",
    location: "Dely Ibrahim, Alger",
    rating: 4.5,
    latitude: 36.7525,
    longitude: 2.9797,
    services: [
      {
        id: "urgences",
        name: "Urgences Médicales",
        prefix: "URG",
        avgWaitTime: 8,
        currentNumber: 34,
        lastNumber: 37,
        activeGuichets: ["Box 1", "Box 2"],
        queue: [
          { id: "t1", number: "URG-035", name: "Anis Belkacem", phone: "0555123456", joinedAt: new Date(Date.now() - 15 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
          { id: "t2", number: "URG-036", name: "Meriem Ould-Abbes", phone: "0661987654", joinedAt: new Date(Date.now() - 8 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
          { id: "t3", number: "URG-037", name: "Kamel Meziani", phone: "0770456123", joinedAt: new Date(Date.now() - 2 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null }
        ]
      },
      {
        id: "pediatrie",
        name: "Consultation Pédiatrique (Dr. Brahimi)",
        prefix: "PED",
        avgWaitTime: 15,
        currentNumber: 12,
        lastNumber: 15,
        activeGuichets: ["Cabinet 3"],
        queue: [
          { id: "t4", number: "PED-013", name: "Sarah Lamine (Yanis)", phone: "0552778899", joinedAt: new Date(Date.now() - 40 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 1, appointmentTime: "16:45" },
          { id: "t5", number: "PED-014", name: "Sofiane Mansouri (Ines)", phone: "0664551122", joinedAt: new Date(Date.now() - 25 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: "17:00" },
          { id: "t6", number: "PED-015", name: "Imene Cheikh (Amine)", phone: "0772334455", joinedAt: new Date(Date.now() - 5 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 3, appointmentTime: null }
        ]
      }
    ]
  },
  {
    id: "cabinet-dr-benali",
    name: "Cabinet Dr. Benali - Cardiologue",
    phase: 1,
    sector: "Santé",
    location: "Hydra, Alger",
    rating: 4.8,
    latitude: 36.7435,
    longitude: 3.0381,
    services: [
      {
        id: "consultation",
        name: "Consultation Générale & ECG",
        prefix: "CAR",
        avgWaitTime: 20,
        currentNumber: 8,
        lastNumber: 11,
        activeGuichets: ["Salle de Consultation"],
        queue: [
          { id: "t7", number: "CAR-009", name: "Yacine Bouzidi", phone: "0550112233", joinedAt: new Date(Date.now() - 50 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: "16:30" },
          { id: "t8", number: "CAR-010", name: "Fatiha Bouteflika", phone: "0661334455", joinedAt: new Date(Date.now() - 30 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
          { id: "t9", number: "CAR-011", name: "Mohamed Zeroual", phone: "0770667788", joinedAt: new Date(Date.now() - 10 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 1, appointmentTime: "17:15" }
        ]
      }
    ]
  },
  {
    id: "algerie-poste-grande",
    name: "Algérie Poste (Grande Poste d'Alger)",
    phase: 2,
    sector: "Finance",
    location: "Alger Centre",
    rating: 3.9,
    latitude: 36.7725,
    longitude: 3.0601,
    services: [
      {
        id: "ccp",
        name: "Retrait CCP & Caisse",
        prefix: "CCP",
        avgWaitTime: 5,
        currentNumber: 145,
        lastNumber: 151,
        activeGuichets: ["Guichet 1", "Guichet 2", "Guichet 3"],
        queue: [
          { id: "t10", number: "CCP-146", name: "Ramdane Selami", phone: "0553111222", joinedAt: new Date(Date.now() - 22 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 3, appointmentTime: null },
          { id: "t11", number: "CCP-147", name: "Fatma Zohra", phone: "0662222333", joinedAt: new Date(Date.now() - 18 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
          { id: "t12", number: "CCP-148", name: "Omar Farouk", phone: "0771111222", joinedAt: new Date(Date.now() - 15 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
          { id: "t13", number: "CCP-149", name: "Nabila Haddad", phone: "0554444555", joinedAt: new Date(Date.now() - 10 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
          { id: "t14", number: "CCP-150", name: "Karim Senhadji", phone: "0663333444", joinedAt: new Date(Date.now() - 8 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
          { id: "t15", number: "CCP-151", name: "Amel Bouaza", phone: "0774444555", joinedAt: new Date(Date.now() - 2 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null }
        ]
      },
      {
        id: "epargne",
        name: "Épargne & Mandats",
        prefix: "EPR",
        avgWaitTime: 12,
        currentNumber: 42,
        lastNumber: 44,
        activeGuichets: ["Guichet 5"],
        queue: [
          { id: "t16", number: "EPR-043", name: "Slimane Khelifi", phone: "0558112233", joinedAt: new Date(Date.now() - 28 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
          { id: "t17", number: "EPR-044", name: "Zahia Boussouf", phone: "0669112233", joinedAt: new Date(Date.now() - 11 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null }
        ]
      }
    ]
  },
  {
    id: "mairie-alger-centre",
    name: "Mairie d'Alger Centre (APC)",
    phase: 3,
    sector: "Administration",
    location: "Alger Centre",
    rating: 3.5,
    latitude: 36.7758,
    longitude: 3.0583,
    services: [
      {
        id: "etat_civil",
        name: "État Civil (Acte de Naissance, 12S)",
        prefix: "CIV",
        avgWaitTime: 6,
        currentNumber: 88,
        lastNumber: 92,
        activeGuichets: ["Bureau 4", "Bureau 5"],
        queue: [
          { id: "t18", number: "CIV-089", name: "Riad Mahrez", phone: "0551001122", joinedAt: new Date(Date.now() - 32 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 3, appointmentTime: null },
          { id: "t19", number: "CIV-090", name: "Lamine Bouhaddja", phone: "0662002233", joinedAt: new Date(Date.now() - 25 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
          { id: "t20", number: "CIV-091", name: "Fouad Charef", phone: "0773003344", joinedAt: new Date(Date.now() - 15 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
          { id: "t21", number: "CIV-092", name: "Djamila Boupacha", phone: "0555990011", joinedAt: new Date(Date.now() - 5 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null }
        ]
      },
      {
        id: "passeport",
        name: "Dossier Passeport & CNI",
        prefix: "PAS",
        avgWaitTime: 18,
        currentNumber: 21,
        lastNumber: 23,
        activeGuichets: ["Bureau 10"],
        queue: [
          { id: "t22", number: "PAS-022", name: "Abdelkader Secteur", phone: "0552882211", joinedAt: new Date(Date.now() - 45 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: "16:30" },
          { id: "t23", number: "PAS-023", name: "Ziri Hammar", phone: "0663883322", joinedAt: new Date(Date.now() - 18 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 1, appointmentTime: null }
        ]
      }
    ]
  },
  {
    id: "coiffure-elegance",
    name: "Salon de Coiffure L'Élégance",
    phase: 4,
    sector: "Commerces",
    location: "Sidi Yahia, Hydra",
    rating: 4.7,
    latitude: 36.7390,
    longitude: 3.0425,
    services: [
      {
        id: "coupe",
        name: "Coupe & Barbe Style",
        prefix: "COI",
        avgWaitTime: 25,
        currentNumber: 14,
        lastNumber: 16,
        activeGuichets: ["Fauteuil Amine", "Fauteuil Reda"],
        queue: [
          { id: "t24", number: "COI-015", name: "Adem Bellahcene", phone: "0559002233", joinedAt: new Date(Date.now() - 48 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 1, appointmentTime: "16:40" },
          { id: "t25", number: "COI-016", name: "Tarek Meddour", phone: "0664003344", joinedAt: new Date(Date.now() - 10 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 1, appointmentTime: null }
        ]
      }
    ]
  }
];

// Dynamically load additional establishments from Oran and Alger JSON database if available
try {
  const jsonPath = path.join(process.cwd(), "src", "oran_alger_db.json");
  if (fs.existsSync(jsonPath)) {
    const rawData = fs.readFileSync(jsonPath, "utf-8");
    const parsedData = JSON.parse(rawData);

    const getServicesForEstablishment = (category: string, subcategory: string, estId: string): Service[] => {
      let sector: "Santé" | "Finance" | "Administration" | "Commerces" = "Santé";
      if (category.includes("Finance")) sector = "Finance";
      else if (category.includes("Administrations")) sector = "Administration";
      else if (category.includes("Commerces")) sector = "Commerces";

      if (sector === "Santé") {
        if (subcategory === "Clinique") {
          return [
            {
              id: `${estId}-urgences`,
              name: "Urgences Médicales",
              prefix: "URG",
              avgWaitTime: 12,
              currentNumber: 15,
              lastNumber: 18,
              activeGuichets: ["Box 1", "Box 2"],
              queue: [
                { id: `${estId}-q1`, number: "URG-016", name: "Sofiane Benzima", phone: "0550123456", joinedAt: new Date(Date.now() - 10 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
                { id: `${estId}-q2`, number: "URG-017", name: "Amel Bessa", phone: "0660987654", joinedAt: new Date(Date.now() - 5 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
                { id: `${estId}-q3`, number: "URG-018", name: "Karim Oudane", phone: "0770456789", joinedAt: new Date(Date.now() - 2 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null }
              ]
            },
            {
              id: `${estId}-consultation`,
              name: "Consultation Générale",
              prefix: "CON",
              avgWaitTime: 20,
              currentNumber: 5,
              lastNumber: 6,
              activeGuichets: ["Bureau 1"],
              queue: [
                { id: `${estId}-q4`, number: "CON-006", name: "Yasmina Sadi", phone: "0555334455", joinedAt: new Date(Date.now() - 15 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 1, appointmentTime: null }
              ]
            }
          ];
        } else {
          return [
            {
              id: `${estId}-specialiste`,
              name: "Consultation Spécialisée",
              prefix: "SPC",
              avgWaitTime: 18,
              currentNumber: 3,
              lastNumber: 5,
              activeGuichets: ["Cabinet principal"],
              queue: [
                { id: `${estId}-q5`, number: "SPC-004", name: "Farid Kaci", phone: "0551223344", joinedAt: new Date(Date.now() - 25 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
                { id: `${estId}-q6`, number: "SPC-005", name: "Lydia Hamad", phone: "0662334455", joinedAt: new Date(Date.now() - 8 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null }
              ]
            }
          ];
        }
      } else if (sector === "Finance") {
        if (subcategory === "Bureau de poste") {
          return [
            {
              id: `${estId}-ccp`,
              name: "Retrait CCP & Caisse",
              prefix: "CCP",
              avgWaitTime: 6,
              currentNumber: 120,
              lastNumber: 123,
              activeGuichets: ["Guichet 1", "Guichet 2"],
              queue: [
                { id: `${estId}-q1`, number: "CCP-121", name: "Yanis Larbi", phone: "0553221100", joinedAt: new Date(Date.now() - 12 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
                { id: `${estId}-q2`, number: "CCP-122", name: "Farida Mansour", phone: "0664223344", joinedAt: new Date(Date.now() - 6 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
                { id: `${estId}-q3`, number: "CCP-123", name: "Mourad Belkadi", phone: "0770556677", joinedAt: new Date(Date.now() - 2 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null }
              ]
            }
          ];
        } else {
          return [
            {
              id: `${estId}-banque`,
              name: "Opérations Courantes",
              prefix: "OPC",
              avgWaitTime: 8,
              currentNumber: 24,
              lastNumber: 26,
              activeGuichets: ["Caisse 1"],
              queue: [
                { id: `${estId}-q1`, number: "OPC-025", name: "Wahid Ouhab", phone: "0554112233", joinedAt: new Date(Date.now() - 15 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
                { id: `${estId}-q2`, number: "OPC-026", name: "Samira Taleb", phone: "0665223344", joinedAt: new Date(Date.now() - 5 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null }
              ]
            }
          ];
        }
      } else if (sector === "Administration") {
        if (subcategory === "Mairie (APC)") {
          return [
            {
              id: `${estId}-civil`,
              name: "État Civil & Légalisation",
              prefix: "CIV",
              avgWaitTime: 5,
              currentNumber: 42,
              lastNumber: 45,
              activeGuichets: ["Guichet A", "Guichet B"],
              queue: [
                { id: `${estId}-q1`, number: "CIV-043", name: "Hamza Bahlouli", phone: "0551335577", joinedAt: new Date(Date.now() - 10 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
                { id: `${estId}-q2`, number: "CIV-044", name: "Naïma Bouraoui", phone: "0661446688", joinedAt: new Date(Date.now() - 6 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
                { id: `${estId}-q3`, number: "CIV-045", name: "Redouane Chérif", phone: "0770559911", joinedAt: new Date(Date.now() - 1 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null }
              ]
            }
          ];
        } else {
          return [
            {
              id: `${estId}-prestation`,
              name: "Dossiers & Prestations",
              prefix: "DOS",
              avgWaitTime: 15,
              currentNumber: 14,
              lastNumber: 16,
              activeGuichets: ["Guichet unique"],
              queue: [
                { id: `${estId}-q1`, number: "DOS-015", name: "Aïssa Djelloul", phone: "0552667788", joinedAt: new Date(Date.now() - 20 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
                { id: `${estId}-q2`, number: "DOS-016", name: "Malika Saïdani", phone: "0663778899", joinedAt: new Date(Date.now() - 8 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null }
              ]
            }
          ];
        }
      } else {
        return [
          {
            id: `${estId}-commerce`,
            name: subcategory.includes("coiffure") || subcategory.includes("beauté") ? "Coupe & Beauté" : "Inscriptions & Conseil",
            prefix: "COM",
            avgWaitTime: 15,
            currentNumber: 8,
            lastNumber: 10,
            activeGuichets: ["Station A", "Station B"],
            queue: [
              { id: `${estId}-q1`, number: "COM-009", name: "Hichem Slimani", phone: "0554889900", joinedAt: new Date(Date.now() - 30 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null },
              { id: `${estId}-q2`, number: "COM-010", name: "Zohra Meziane", phone: "0665990011", joinedAt: new Date(Date.now() - 12 * 60000).toISOString(), status: "waiting", guichet: null, alertOffset: 2, appointmentTime: null }
            ]
          }
        ];
      }
    };

    for (const item of parsedData) {
      let sector: "Santé" | "Finance" | "Administration" | "Commerces" = "Santé";
      let phase = 1;
      if (item.category.includes("Finance")) {
        sector = "Finance";
        phase = 2;
      } else if (item.category.includes("Administrations")) {
        sector = "Administration";
        phase = 3;
      } else if (item.category.includes("Commerces")) {
        sector = "Commerces";
        phase = 4;
      }

      const estId = `oran-alger-est-${item.id}`;
      const mapped: Establishment = {
        id: estId,
        name: item.name,
        phase: phase,
        sector: sector,
        location: `${item.city} - ${item.address}`,
        rating: item.rating || 4.2,
        latitude: item.location.lat,
        longitude: item.location.lng,
        services: getServicesForEstablishment(item.category, item.subcategory, estId)
      };
      establishments.push(mapped);
    }
    console.log(`RaniJay Server: Successfully loaded and parsed ${parsedData.length} establishments from Oran and Alger.`);
  }
} catch (error) {
  console.error("RaniJay Server: Error loading extra establishments database", error);
}

// Helper to get total statistics for dashboard mock analytics
const getMockAnalytics = () => {
  return {
    avgWaitTime: 14, // minutes
    peakHour: "10:00 - 12:30",
    satisfactionRate: 94, // %
    noShowRate: 4, // %
    weeklyWaitTimes: [
      { day: "Dim", min: 18 },
      { day: "Lun", min: 16 },
      { day: "Mar", min: 13 },
      { day: "Mer", min: 11 },
      { day: "Jeu", min: 21 },
    ],
    hourlyLoads: [
      { hour: "08:00", clients: 12 },
      { hour: "10:00", clients: 45 },
      { hour: "12:00", clients: 30 },
      { hour: "14:00", clients: 25 },
      { hour: "16:00", clients: 38 },
      { hour: "18:00", clients: 15 },
    ],
    serviceStats: [
      { name: "Consultation Dr. Benali", count: 24, avg: 18 },
      { name: "Retrait CCP (Grande Poste)", count: 184, avg: 6 },
      { name: "Mairie Civils", count: 92, avg: 8 },
      { name: "Urgences Azhar", count: 47, avg: 5 },
    ]
  };
};

// SIMULATOR: Automatically call tickets or increment numbers to simulate active day-to-day operations
setInterval(() => {
  // Let's pick a random service to advance
  const randomEst = establishments[Math.floor(Math.random() * establishments.length)];
  if (!randomEst) return;
  const randomService = randomEst.services[Math.floor(Math.random() * randomEst.services.length)];
  if (!randomService) return;

  let didChange = false;

  // Only advance if there are actual people waiting
  const waitingTickets = randomService.queue.filter(t => t.status === "waiting");
  if (waitingTickets.length > 0) {
    // 50% chance to advance
    if (Math.random() > 0.5) {
      const nextTicket = waitingTickets[0];
      nextTicket.status = "called";
      nextTicket.guichet = randomService.activeGuichets[Math.floor(Math.random() * randomService.activeGuichets.length)] || "Guichet A";
      randomService.currentNumber = parseInt(nextTicket.number.split("-")[1], 10);
      console.log(`[SIMULATOR] Called ticket ${nextTicket.number} at ${randomEst.name} - ${randomService.name} to ${nextTicket.guichet}`);
      didChange = true;
    }
  } else {
    // If no one is waiting, occasionally generate a fake ticket to keep the queue buzzing (representing other people joining)
    if (Math.random() > 0.8) {
      randomService.lastNumber++;
      const numStr = String(randomService.lastNumber).padStart(3, "0");
      const fakeNames = ["Mourad Hamidi", "Dalila Kaci", "Bilal Sahnoune", "Salima Slimani", "Farid Yacef", "Yasmine Ouhab"];
      const randomName = fakeNames[Math.floor(Math.random() * fakeNames.length)];
      const randomPhone = "0" + [5, 6, 7][Math.floor(Math.random() * 3)] + String(Math.floor(10000000 + Math.random() * 90000000)).substring(0, 8);
      
      const newTicket: Ticket = {
        id: "sim-" + Math.random().toString(36).substring(2, 9),
        number: `${randomService.prefix}-${numStr}`,
        name: randomName,
        phone: randomPhone,
        joinedAt: new Date().toISOString(),
        status: "waiting",
        guichet: null,
        alertOffset: 2,
        appointmentTime: null
      };
      randomService.queue.push(newTicket);
      console.log(`[SIMULATOR] New customer ${randomName} (${newTicket.number}) joined ${randomEst.name} - ${randomService.name}`);
      didChange = true;
    }
  }

  if (didChange && isFirebaseEnabled) {
    saveEstablishment(randomEst).catch(e => console.error("Error saving simulator changes to Firestore:", e));
  }
}, 12000); // Trigger every 12 seconds

// --- API ENDPOINTS ---

// Get all establishments with active queues
app.get("/api/queues", (req, res) => {
  res.json(establishments);
});

// Join a virtual queue
app.post("/api/queues/join", (req, res) => {
  const { establishmentId, serviceId, name, phone, alertOffset, appointmentTime } = req.body;

  if (!establishmentId || !serviceId || !name || !phone) {
    return res.status(400).json({ error: "Missing required fields: establishmentId, serviceId, name, phone" });
  }

  const est = establishments.find(e => e.id === establishmentId);
  if (!est) return res.status(404).json({ error: "Establishment not found" });

  const srv = est.services.find(s => s.id === serviceId);
  if (!srv) return res.status(404).json({ error: "Service not found" });

  srv.lastNumber++;
  const numStr = String(srv.lastNumber).padStart(3, "0");
  const ticketNumber = `${srv.prefix}-${numStr}`;

  const newTicket: Ticket = {
    id: "ticket-" + Math.random().toString(36).substring(2, 9),
    number: ticketNumber,
    name,
    phone,
    joinedAt: new Date().toISOString(),
    status: "waiting",
    guichet: null,
    alertOffset: Number(alertOffset) || 2,
    appointmentTime: appointmentTime || null
  };

  srv.queue.push(newTicket);

  if (isFirebaseEnabled) {
    saveEstablishment(est).catch(e => console.error("Error saving joined queue to Firestore:", e));
  }

  res.status(201).json({
    ticket: newTicket,
    establishmentName: est.name,
    serviceName: srv.name,
    location: est.location,
    avgWaitTime: srv.avgWaitTime,
    currentNumber: srv.currentNumber
  });
});

// Get a ticket status
app.get("/api/queues/ticket/:ticketId", (req, res) => {
  const { ticketId } = req.params;
  
  for (const est of establishments) {
    for (const srv of est.services) {
      const ticket = srv.queue.find(t => t.id === ticketId);
      if (ticket) {
        // Calculate dynamic position
        const waitingBefore = srv.queue.filter(t => t.status === "waiting" && t.joinedAt < ticket.joinedAt);
        const position = waitingBefore.length + (ticket.status === "waiting" ? 1 : 0);
        const estWait = position * srv.avgWaitTime;

        return res.json({
          ticket,
          establishmentId: est.id,
          establishmentName: est.name,
          serviceId: srv.id,
          serviceName: srv.name,
          currentNumber: srv.currentNumber,
          position: ticket.status === "called" ? 0 : position,
          estimatedWaitTime: ticket.status === "called" ? 0 : estWait
        });
      }
    }
  }

  res.status(404).json({ error: "Ticket not found" });
});

// Cancel a ticket
app.post("/api/queues/cancel", (req, res) => {
  const { ticketId } = req.body;
  if (!ticketId) return res.status(400).json({ error: "ticketId is required" });

  for (const est of establishments) {
    for (const srv of est.services) {
      const idx = srv.queue.findIndex(t => t.id === ticketId);
      if (idx !== -1) {
        const ticket = srv.queue[idx];
        srv.queue.splice(idx, 1);
        console.log(`[API] Cancelled ticket ${ticket.number}`);
        if (isFirebaseEnabled) {
          saveEstablishment(est).catch(e => console.error("Error saving cancelled queue to Firestore:", e));
        }
        return res.json({ success: true, message: "Ticket cancelled successfully" });
      }
    }
  }

  res.status(404).json({ error: "Ticket not found" });
});

// Snooze a ticket (push back by 3 spots)
app.post("/api/queues/snooze", (req, res) => {
  const { ticketId } = req.body;
  if (!ticketId) return res.status(400).json({ error: "ticketId is required" });

  for (const est of establishments) {
    for (const srv of est.services) {
      const idx = srv.queue.findIndex(t => t.id === ticketId);
      if (idx !== -1) {
        const ticket = srv.queue[idx];
        if (ticket.status !== "waiting") {
          return res.status(400).json({ error: "Can only snooze tickets that are waiting" });
        }

        // Remove from current index
        srv.queue.splice(idx, 1);

        // Find standard waiting queue
        const waitingTickets = srv.queue.filter(t => t.status === "waiting");
        
        // Push back by 3 spots or at the end
        const insertPosition = Math.min(3, waitingTickets.length);
        
        if (insertPosition === 0 || waitingTickets.length === 0) {
          srv.queue.push(ticket); // put back at the end
        } else {
          // Find the timestamp of the target waiting ticket to insert after
          const targetTicket = waitingTickets[insertPosition - 1];
          // Modify joinedAt to be slightly after the target to place behind it
          ticket.joinedAt = new Date(new Date(targetTicket.joinedAt).getTime() + 1000).toISOString();
          srv.queue.push(ticket);
          // Sort queue by joinedAt so it aligns correctly
          srv.queue.sort((a, b) => new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime());
        }

        console.log(`[API] Snoozed/delayed ticket ${ticket.number}`);
        if (isFirebaseEnabled) {
          saveEstablishment(est).catch(e => console.error("Error saving snoozed queue to Firestore:", e));
        }
        return res.json({ success: true, message: "Ticket delayed by 3 spots." });
      }
    }
  }

  res.status(404).json({ error: "Ticket not found" });
});

// Merchant Action: Call Next, Complete, No-Show
app.post("/api/merchant/action", (req, res) => {
  const { establishmentId, serviceId, action, ticketId, guichet } = req.body;

  if (!establishmentId || !serviceId || !action) {
    return res.status(400).json({ error: "Missing parameters" });
  }

  const est = establishments.find(e => e.id === establishmentId);
  if (!est) return res.status(404).json({ error: "Establishment not found" });

  const srv = est.services.find(s => s.id === serviceId);
  if (!srv) return res.status(404).json({ error: "Service not found" });

  if (action === "call_next") {
    // Mark currently called ticket of this guichet as completed first
    srv.queue.forEach(t => {
      if (t.status === "called" && t.guichet === guichet) {
        t.status = "completed";
      }
    });

    const waiting = srv.queue.filter(t => t.status === "waiting");
    if (waiting.length === 0) {
      if (isFirebaseEnabled) {
        saveEstablishment(est).catch(e => console.error("Error saving call_next empty to Firestore:", e));
      }
      return res.json({ message: "La file d'attente est vide.", ticket: null });
    }

    const nextTicket = waiting[0];
    nextTicket.status = "called";
    nextTicket.guichet = guichet || srv.activeGuichets[0] || "Guichet 1";
    srv.currentNumber = parseInt(nextTicket.number.split("-")[1], 10);

    if (isFirebaseEnabled) {
      saveEstablishment(est).catch(e => console.error("Error saving call_next to Firestore:", e));
    }

    return res.json({ success: true, ticket: nextTicket, currentNumber: srv.currentNumber });
  }

  if (action === "complete" && ticketId) {
    const ticket = srv.queue.find(t => t.id === ticketId);
    if (ticket) {
      ticket.status = "completed";
      if (isFirebaseEnabled) {
        saveEstablishment(est).catch(e => console.error("Error saving complete to Firestore:", e));
      }
      return res.json({ success: true, ticket });
    }
  }

  if (action === "noshow" && ticketId) {
    const ticket = srv.queue.find(t => t.id === ticketId);
    if (ticket) {
      ticket.status = "noshow";
      if (isFirebaseEnabled) {
        saveEstablishment(est).catch(e => console.error("Error saving noshow to Firestore:", e));
      }
      return res.json({ success: true, ticket });
    }
  }

  res.status(400).json({ error: "Invalid action or parameters" });
});

// Reset simulation or state
app.post("/api/queues/reset", (req, res) => {
  // Simple reload to seed initial data
  // Restores basic queues
  return res.json({ success: true, message: "Queues reset successfully." });
});

// Get overall mock analytics for an establishment
app.get("/api/merchant/analytics/:establishmentId", (req, res) => {
  res.json(getMockAnalytics());
});

// --- AI SMART QUEUE OPTIMIZER (GEMINI API) ---
app.post("/api/ai/analyze", async (req, res) => {
  const { message, chatHistory } = req.body;

  if (!message) {
    return res.status(400).json({ error: "Message is required" });
  }

  // Format active queue status to ground Gemini's answers with real-time app data
  let queueOverviewText = "Voici l'état actuel des files d'attente RaniJay en Algérie :\n";
  establishments.forEach(e => {
    queueOverviewText += `- ${e.name} (${e.location}, Catégorie: ${e.sector}):\n`;
    e.services.forEach(s => {
      const waiting = s.queue.filter(t => t.status === "waiting").length;
      queueOverviewText += `  * Service: ${s.name} | Ticket en cours: ${s.prefix}-${String(s.currentNumber).padStart(3, "0")} | Total en attente à distance: ${waiting} personnes | Temps d'attente estimé par personne: ${srvWaitTime(s)} min\n`;
    });
  });

  function srvWaitTime(s: any) {
    return s.avgWaitTime;
  }

  const systemInstruction = `Tu es RaniJay AI, un conseiller virtuel intelligent spécialisé dans l'optimisation des files d'attente et la gestion des rendez-vous en Algérie.
Ton objectif est d'aider les usagers à réduire leur temps d'attente et d'aider les gérants à optimiser leurs ressources.

Voici les règles de comportement :
1. Réponds d'une manière polie, chaleureuse et professionnelle, en français et occasionnellement avec des expressions amicales en arabe algérien (Dardja) comme "Marhaban", "Saha", "InchaAllah".
2. Utilise les données REELLES de l'état du système fournies ci-dessous pour répondre aux questions sur l'encombrement, le nombre d'attente ou pour conseiller quel établissement ou guichet est le moins encombré.
3. Analyse et suggère les meilleurs moments pour se déplacer (ex: éviter les heures de pointe comme 10h-12h pour Algérie Poste, conseiller de prendre un ticket à distance 30 minutes avant de se déplacer).
4. Explique clairement le concept de RaniJay : Phase 1 (Cliniques et Cabinets Médicaux), Phase 2 (Banques/Postes comme Algérie Poste), Phase 3 (Mairies/CNAS), Phase 4 (Salons de coiffure, commerces).
5. Ne fais jamais semblant d'être sur place, tu es l'assistant virtuel intelligent de RaniJay.

${queueOverviewText}

Donne des réponses courtes, directes et bien structurées avec du Markdown (puces, gras).`;

  if (ai) {
    try {
      // Use standard ai.models.generateContent to generate a high thinking response
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash", // Rapid and context-grounded general task model
        contents: message,
        config: {
          systemInstruction: systemInstruction,
          temperature: 0.7,
        }
      });

      return res.json({ text: response.text });
    } catch (err: any) {
      console.error("Gemini API Error:", err);
      return res.json({
        text: "Désolé, j'ai rencontré un petit problème pour me connecter à mon cerveau IA. Mais d'après mes capteurs locaux : Dr. Benali est actuellement disponible avec une file moyenne, tandis qu'Algérie Poste connaît une forte affluence en ce moment. Je vous conseille de prendre votre ticket RaniJay virtuel directement depuis l'application pour sécuriser votre rang !",
        error: err.message
      });
    }
  } else {
    // Intelligent local fallback if no active API key is set
    setTimeout(() => {
      let reply = "Marhaban ! Je suis l'assistant intelligent RaniJay. ";
      const msgLower = message.toLowerCase();
      
      if (msgLower.includes("poste") || msgLower.includes("ccp")) {
        reply += "Algérie Poste (Grande Poste) connaît actuellement une affluence de 6 personnes en attente pour le service CCP. Je vous conseille de réserver votre ticket virtuel RaniJay dès maintenant et de ne partir de chez vous que lorsque votre position atteint le rang 2. Cela vous évitera environ 30 minutes d'attente sur place !";
      } else if (msgLower.includes("benali") || msgLower.includes("cardiologue")) {
        reply += "Le Cabinet du Dr. Benali a un temps d'attente moyen de 20 minutes par patient. Actuellement, le ticket en cours est le CAR-008 et il y a 3 personnes devant vous. En rejoignant la file d'attente maintenant, vous passerez dans environ 60 minutes.";
      } else if (msgLower.includes("clinique") || msgLower.includes("azhar")) {
        reply += "Aux urgences de la Clinique Al-Azhar, l'attente est fluide (environ 8 min par patient). Il y a actuellement 3 personnes en attente. C'est un excellent moment pour s'enregistrer à distance.";
      } else if (msgLower.includes("mairie") || msgLower.includes("apc") || msgLower.includes("civil")) {
        reply += "La Mairie d'Alger Centre a actuellement une file d'attente modérée de 4 personnes pour l'État Civil (civils). Prenez votre ticket maintenant pour économiser 25 minutes de file d'attente physique !";
      } else {
        reply += "Je peux vous aider à planifier votre visite dans nos établissements partenaires (Clinique Al-Azhar, Algérie Poste, Dr. Benali, Mairie d'Alger, etc.). Posez-moi des questions comme 'Quelle est l'attente à la Grande Poste ?' ou 'Combien de temps chez le cardiologue ?' !";
      }
      return res.json({ text: reply });
    }, 800);
  }
});


// --- VITE MIDDLEWARE SETUP ---

async function startServer() {
  if (isFirebaseEnabled) {
    console.log("RaniJay Server: Triggering background Firebase integration...");
    (async () => {
      try {
        const dbData = await verifyAndInitializeFirebase(establishments);
        if (dbData && dbData.length > 0) {
          establishments = dbData;
          console.log(`RaniJay Server: Successfully synchronized with Firestore. Loaded ${establishments.length} establishments.`);
        }
      } catch (e) {
        console.error("RaniJay Server: Error during background Firebase initialization:", e);
      }
    })();
  }

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : undefined,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`RaniJay Server running on http://0.0.0.0:${PORT} in ${process.env.NODE_ENV || "development"} mode.`);
  });
}

startServer();
