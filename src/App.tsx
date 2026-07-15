import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Clock, Users, Smartphone, MapPin, Building, Star, Search, ShieldCheck, 
  HelpCircle, ArrowRight, CheckCircle, ChevronRight, LayoutDashboard, 
  Sparkles, Calendar, Hourglass, Sun, Moon
} from "lucide-react";
import { Stepper } from "./components/Stepper";
import { UserTicket } from "./components/UserTicket";
import { AIChat } from "./components/AIChat";
import { MerchantDashboard } from "./components/MerchantDashboard";
import { Establishment, Service } from "./types";
import { translations } from "./translations";

export default function App() {
  const [role, setRole] = useState<"user" | "merchant">("user");
  const [lang, setLang] = useState<"fr" | "ar">(() => {
    return (localStorage.getItem("ranijay_lang") as any) || "fr";
  });
  
  const [theme] = useState<"dark">("dark");
  const [showPasswordModal, setShowPasswordModal] = useState<boolean>(false);
  const [passwordInput, setPasswordInput] = useState<string>("");
  const [passwordError, setPasswordError] = useState<boolean>(false);

  // Apply dark theme to document element permanently
  useEffect(() => {
    document.documentElement.classList.add("dark");
    localStorage.setItem("ranijay_theme", "dark");
  }, []);

  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [filterSector, setFilterSector] = useState<string>("Tous");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [visibleCount, setVisibleCount] = useState<number>(6);

  // Reset visible count when filter or search query changes
  useEffect(() => {
    setVisibleCount(6);
  }, [filterSector, searchQuery]);

  // Geolocation & Proximity States
  const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locatingError, setLocatingError] = useState<string | null>(null);
  const [isSortedByProximity, setIsSortedByProximity] = useState<boolean>(false);

  // Automatically request Geolocation on homepage load to prioritize sorting by physical proximity
  useEffect(() => {
    if (navigator.geolocation) {
      setIsLocating(true);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserCoords({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
          setIsSortedByProximity(true);
          setIsLocating(false);
        },
        (error) => {
          console.log("Auto-geolocation fallback on load: ", error.message);
          setIsLocating(false);
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    }
  }, []);
  
  // Virtual queue booking state
  const [activeBooking, setActiveBooking] = useState<{
    est: Establishment | null;
    srv: Service | null;
    step: number;
    completedTicketId: string | null;
  }>({
    est: null,
    srv: null,
    step: 0,
    completedTicketId: null
  });

  // Client user form states
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formAlert, setFormAlert] = useState(2);
  const [formType, setFormType] = useState<"live" | "appointment">("live");
  const [formAppointment, setFormAppointment] = useState("16:30");

  // Track active customer ticket in local state / memory
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);

  const t = translations[lang];

  // Save selected language to localStorage
  useEffect(() => {
    localStorage.setItem("ranijay_lang", lang);
  }, [lang]);

  // Fetch queues from backend Express API
  const fetchQueues = async (isPoll = false) => {
    try {
      const res = await fetch("/api/queues");
      const data = await res.json();
      setEstablishments(data);
      if (!isPoll) setLoading(false);
    } catch (err) {
      console.error(err);
      if (!isPoll) setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueues();
    // Poll queue sizes to keep numbers accurate as simulated tickets progress
    const interval = setInterval(() => fetchQueues(true), 6000);
    return () => clearInterval(interval);
  }, []);

  const handleJoinQueue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBooking.est || !activeBooking.srv || !formName || !formPhone) {
      alert(t.requiredFieldsAlert);
      return;
    }

    try {
      const response = await fetch("/api/queues/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          establishmentId: activeBooking.est.id,
          serviceId: activeBooking.srv.id,
          name: formName,
          phone: formPhone,
          alertOffset: formAlert,
          appointmentTime: formType === "appointment" ? formAppointment : null
        })
      });

      if (response.ok) {
        const data = await response.json();
        setActiveTicketId(data.ticket.id);
        setActiveBooking(prev => ({
          ...prev,
          step: 3, // Go to final ticket view
          completedTicketId: data.ticket.id
        }));
        // Reset form
        setFormName("");
        setFormPhone("");
        setFormAlert(2);
        setFormType("live");
      } else {
        const err = await response.json();
        alert(err.error || "Une erreur s'est produite.");
      }
    } catch (err) {
      console.error(err);
      alert(t.networkErrorAlert);
    }
  };

  const handleCardClick = (est: Establishment) => {
    setActiveBooking({
      est,
      srv: est.services[0] || null,
      step: 1, // Advance to service selection
      completedTicketId: null
    });
    // Scroll smoothly to Stepper workspace
    const element = document.getElementById("booking-workspace");
    element?.scrollIntoView({ behavior: "smooth" });
  };

  // Convert localized sector filter for comparison
  const sectorMapping: Record<string, string> = {
    Tous: "Tous",
    "الكل": "Tous",
    Santé: "Santé",
    "صحة": "Santé",
    Finance: "Finance",
    "مالية": "Finance",
    Administration: "Administration",
    "إدارة": "Administration",
    Commerces: "Commerces",
    "متاجر": "Commerces"
  };

  // Request and sort by physical proximity
  const handleSortByProximity = () => {
    if (isSortedByProximity) {
      setIsSortedByProximity(false);
      setUserCoords(null);
      setLocatingError(null);
      return;
    }

    if (!navigator.geolocation) {
      setLocatingError(t.locationErrorText);
      return;
    }

    setIsLocating(true);
    setLocatingError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserCoords({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setIsSortedByProximity(true);
        setIsLocating(false);
      },
      (error) => {
        console.error("Geolocation error:", error);
        setLocatingError(t.locationErrorText);
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  // Haversine formula to compute distance in kilometers
  const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Earth radius in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const getSortedFilteredEstablishments = () => {
    const filtered = establishments.filter(e => {
      const activeSectorKey = sectorMapping[filterSector] || "Tous";
      const matchesSector = activeSectorKey === "Tous" || e.sector === activeSectorKey;
      
      const matchesSearch = e.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            e.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            e.sector.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSector && matchesSearch;
    });

    if (isSortedByProximity && userCoords) {
      return [...filtered].sort((a, b) => {
        if (a.latitude === undefined || a.longitude === undefined) return 1;
        if (b.latitude === undefined || b.longitude === undefined) return -1;
        const distA = getDistance(userCoords.latitude, userCoords.longitude, a.latitude, a.longitude);
        const distB = getDistance(userCoords.latitude, userCoords.longitude, b.latitude, b.longitude);
        return distA - distB;
      });
    }

    return filtered;
  };

  const filteredEstablishments = getSortedFilteredEstablishments();

  const getSectorIcon = (sector: string) => {
    switch (sector) {
      case "Santé": return "🏥";
      case "Finance": return "💳";
      case "Administration": return "🏛️";
      case "Commerces": return "💈";
      default: return "📍";
    }
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === "Zoubir2026") {
      setRole("merchant");
      setShowPasswordModal(false);
      setPasswordInput("");
      setPasswordError(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setPasswordError(true);
    }
  };

  // Switch role helper
  const handleRoleToggle = (newRole: "user" | "merchant") => {
    if (newRole === "merchant") {
      setShowPasswordModal(true);
      setPasswordInput("");
      setPasswordError(false);
    } else {
      setRole("user");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (role === "merchant") {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 font-sans" dir={lang === "ar" ? "rtl" : "ltr"}>
        {/* Sleek Admin Navbar */}
        <nav className="sticky top-0 z-40 bg-white/80 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-100 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img 
                src="https://i.postimg.cc/CL1f1SyN/Rani-Jay.png" 
                alt="RaniJay Logo" 
                className="h-9 w-auto object-contain cursor-pointer"
                onClick={() => handleRoleToggle("user")}
              />
              <span className="h-5 w-[1px] bg-slate-200 dark:bg-slate-800 hidden sm:block"></span>
              <span className="text-xs font-bold bg-brand-light/40 border border-brand-accent/20 text-brand-primary px-2.5 py-1 rounded-full hidden sm:block">
                {t.proTag}
              </span>
            </div>
            
            <div className="flex items-center gap-3">
              {/* Language toggle inside Admin Navbar */}
              <button
                onClick={() => setLang(lang === "fr" ? "ar" : "fr")}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <span>🌐</span>
                <span>{lang === "fr" ? "العربية" : "Français"}</span>
              </button>

              <button
                onClick={() => handleRoleToggle("user")}
                className="text-xs font-bold px-4 py-2 bg-brand-primary text-brand-accent rounded-xl border border-brand-accent/20 hover:bg-brand-secondary transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
              >
                <span>{t.userPortal}</span>
                <ArrowRight className={`w-3.5 h-3.5 ${lang === "ar" ? "rotate-180" : ""}`} />
              </button>
            </div>
          </div>
        </nav>
        
        {/* Render Merchant Terminal */}
        <MerchantDashboard lang={lang} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 font-sans transition-colors duration-300" dir={lang === "ar" ? "rtl" : "ltr"}>
      
      {/* 1. PUBLIC NAVBAR INTEGRATION */}
      <nav className="sticky top-0 z-40 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-100 dark:border-slate-800/80 transition-all">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            
            {/* Brand Logo Integration */}
            <div className="flex items-center gap-3">
              <img 
                src="https://i.postimg.cc/CL1f1SyN/Rani-Jay.png" 
                alt="RaniJay" 
                className="h-10 w-auto object-contain cursor-pointer"
                onClick={() => {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            </div>

            {/* Middle Nav Links */}
            <div className="hidden md:flex items-center gap-6">
              <a href="#sectors-bento" className="text-xs font-bold text-slate-600 hover:text-brand-primary dark:text-slate-400 dark:hover:text-brand-accent transition-colors">{t.partners}</a>
              <a href="#booking-workspace" className="text-xs font-bold text-slate-600 hover:text-brand-primary dark:text-slate-400 dark:hover:text-brand-accent transition-colors">{t.takeTicket}</a>
              <a href="#phases-road" className="text-xs font-bold text-slate-600 hover:text-brand-primary dark:text-slate-400 dark:hover:text-brand-accent transition-colors">{t.ourVision}</a>
            </div>

            {/* Right Action Switch (Customer vs Pro & Language switcher) */}
            <div className="flex items-center gap-1.5 sm:gap-3">
              {/* LANGUAGE TOGGLE BUTTON */}
              <button
                onClick={() => setLang(lang === "fr" ? "ar" : "fr")}
                className="px-2 py-1.5 sm:px-3 sm:py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer border border-slate-200 dark:border-slate-700"
              >
                <span className="text-xs sm:text-sm">🌐</span>
                <span className="hidden min-[380px]:inline sm:hidden">{lang === "fr" ? "AR" : "FR"}</span>
                <span className="hidden sm:inline">{lang === "fr" ? "العربية" : "Français"}</span>
              </button>

              {activeTicketId && (
                <button
                  onClick={() => {
                    setActiveBooking(prev => ({
                      ...prev,
                      step: 3,
                      completedTicketId: activeTicketId
                    }));
                    document.getElementById("booking-workspace")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 bg-brand-accent/25 dark:bg-brand-accent/20 text-brand-secondary dark:text-brand-accent border border-brand-accent/35 rounded-full text-[10px] font-extrabold animate-pulse cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5 animate-ring" />
                  <span className="hidden min-[380px]:inline">{t.followTicket}</span>
                </button>
              )}
              
              <button
                onClick={() => handleRoleToggle("merchant")}
                className="text-xs font-bold px-2.5 py-1.5 sm:px-4 sm:py-2 text-slate-700 hover:text-brand-primary dark:text-slate-300 dark:hover:text-brand-accent transition flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-xl cursor-pointer border border-slate-200 dark:border-slate-700"
                title={t.merchantPortal}
              >
                <LayoutDashboard className="w-4 h-4 text-brand-primary dark:text-brand-accent shrink-0" />
                <span className="hidden sm:inline">{t.merchantPortal}</span>
              </button>
            </div>

          </div>
        </div>
      </nav>

      {/* 2. PREMIUM HERO BANNER SECTION */}
      <section className="relative overflow-hidden pt-6 pb-10 md:pt-20 md:pb-32 bg-white dark:bg-slate-900 border-b border-slate-150 dark:border-slate-800">
        <div className="absolute inset-0 bg-radial-at-t from-brand-light/30 via-transparent to-transparent pointer-events-none" />
        
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-12 items-center">
          
          {/* Hero text */}
          <div className="lg:col-span-7 space-y-4 md:space-y-6 text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-light dark:bg-brand-primary/40 border border-brand-accent/30 rounded-full text-brand-primary dark:text-brand-accent font-bold text-xs uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-brand-accent animate-pulse" />
              <span>{t.badgeText}</span>
            </div>
            
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-slate-900 dark:text-white tracking-tight leading-none">
              {lang === "ar" ? (
                <>
                  راني جاي : لا تنتظر دورك <span className="bg-clip-text text-transparent bg-gradient-to-r from-brand-primary to-brand-accent">في عين المكان.</span>
                </>
              ) : (
                <>
                  RaniJay : Ne faites plus la queue <span className="bg-clip-text text-transparent bg-gradient-to-r from-brand-secondary to-brand-accent">sur place.</span>
                </>
              )}
            </h1>
            
            <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm md:text-base leading-relaxed max-w-2xl font-medium hidden sm:block">
              {t.heroDescription}
            </p>

            <div className="flex flex-wrap gap-4 pt-1">
              <a
                href="#sectors-bento"
                className="px-6 py-3 bg-brand-primary hover:bg-brand-secondary text-brand-accent font-bold rounded-xl text-xs sm:text-sm tracking-tight shadow-md hover:shadow-lg transition-all duration-300 flex items-center gap-2 cursor-pointer border border-brand-accent/20"
              >
                <span>{t.joinQueueBtn}</span>
                <ArrowRight className={`w-4 h-4 ${lang === "ar" ? "rotate-180" : ""}`} />
              </a>
              <a
                href="#phases-road"
                className="px-6 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl text-xs sm:text-sm transition cursor-pointer flex items-center gap-1.5 hidden md:flex"
              >
                <span>{t.discoverVisionBtn}</span>
              </a>
            </div>

            {/* Quick stats indicators */}
            <div className="grid-cols-3 gap-6 pt-8 border-t border-slate-100 dark:border-slate-800 max-w-md hidden md:grid">
              <div>
                <p className="text-2xl font-extrabold text-brand-primary dark:text-brand-accent">{t.stat1Value}</p>
                <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">{t.stat1Label}</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-brand-primary dark:text-brand-accent">{t.stat2Value}</p>
                <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">{t.stat2Label}</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-brand-primary dark:text-brand-accent">{t.stat3Value}</p>
                <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">{t.stat3Label}</p>
              </div>
            </div>
          </div>

          {/* Hero right bento preview */}
          <div className="hidden lg:block lg:col-span-5 relative">
            <div className="absolute inset-0 bg-gradient-to-tr from-brand-primary/10 to-brand-accent/15 rounded-3xl blur-3xl -z-10" />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5 }}
              className="bg-slate-900 text-white p-6 rounded-3xl shadow-2xl border border-slate-800 space-y-4 max-w-sm mx-auto text-left"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-ping" />
                  <span className="text-[10px] font-bold text-brand-accent uppercase tracking-widest">{t.liveIndicator}</span>
                </div>
                <span className="text-[10px] text-slate-400">{t.locationAlgeria}</span>
              </div>

              {/* Mock current ticketing */}
              <div className="space-y-3">
                <div className="p-3.5 bg-slate-950 rounded-xl space-y-1 border border-slate-800/50">
                  <span className="text-[9px] uppercase font-bold text-slate-400">
                    {lang === "ar" ? "عيادة الأزهر (دالي براهيم)" : "Clinique Al-Azhar (Dely Ibrahim)"}
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">{lang === "ar" ? "المستعجلات العامة" : "Urgences Générales"}</span>
                    <span className="text-xs font-bold text-brand-accent">{lang === "ar" ? "خدمة: URG-034" : "Servi : URG-034"}</span>
                  </div>
                  <div className="w-full bg-slate-800 h-1 rounded-full overflow-hidden mt-2">
                    <div className="bg-brand-accent h-full w-[85%]"></div>
                  </div>
                </div>

                <div className="p-3.5 bg-slate-950 rounded-xl space-y-1 border border-slate-800/50">
                  <span className="text-[9px] uppercase font-bold text-slate-400">
                    {lang === "ar" ? "بريد الجزائر (البريد المركزي)" : "Algérie Poste (Grande Poste)"}
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">{lang === "ar" ? "سحب الأموال CCP" : "Retrait CCP"}</span>
                    <span className="text-xs font-bold text-brand-accent">{lang === "ar" ? "خدمة: CCP-145" : "Servi : CCP-145"}</span>
                  </div>
                  <div className="w-full bg-slate-800 h-1 rounded-full overflow-hidden mt-2">
                    <div className="bg-brand-accent h-full w-[60%]"></div>
                  </div>
                </div>
              </div>

              <div className="text-center pt-2">
                <p className="text-[10px] text-slate-400">{t.advancementSimulation}</p>
              </div>
            </motion.div>
          </div>

        </div>
      </section>

      {/* 3. THE 4 PHASES PRESENTATION */}
      <section id="phases-road" className="py-8 md:py-20 bg-slate-50 dark:bg-slate-950 border-b border-slate-150 dark:border-slate-900 hidden md:block">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <span className="text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-widest block">{t.roadBadge}</span>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">{t.roadTitle}</h2>
            <p className="text-slate-500 text-xs sm:text-sm">{t.roadDesc}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-left">
            
            {/* Phase 1 card */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border-2 border-brand-accent/30 shadow-brand/10 space-y-4 relative">
              <span className="absolute top-4 right-4 text-[9px] font-bold bg-brand-primary text-brand-accent px-2.5 py-1 rounded-full">{t.phaseCurrent}</span>
              <div className="w-10 h-10 bg-brand-light/35 text-brand-primary rounded-xl flex items-center justify-center font-bold text-base">
                01
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">{t.phase1Title}</h4>
              <p className="text-slate-500 text-xs leading-relaxed">{t.phase1Desc}</p>
            </div>

            {/* Phase 2 card */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-xs space-y-4">
              <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-xl flex items-center justify-center font-bold text-base">
                02
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">{t.phase2Title}</h4>
              <p className="text-slate-500 text-xs leading-relaxed">{t.phase2Desc}</p>
            </div>

            {/* Phase 3 card */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-xs space-y-4">
              <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-xl flex items-center justify-center font-bold text-base">
                03
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">{t.phase3Title}</h4>
              <p className="text-slate-500 text-xs leading-relaxed">{t.phase3Desc}</p>
            </div>

            {/* Phase 4 card */}
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-xs space-y-4">
              <div className="w-10 h-10 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-xl flex items-center justify-center font-bold text-base">
                04
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">{t.phase4Title}</h4>
              <p className="text-slate-500 text-xs leading-relaxed">{t.phase4Desc}</p>
            </div>

          </div>

        </div>
      </section>

      {/* 4. ACTIVE QUEUES EXPLORER */}
      <section id="sectors-bento" className="py-8 md:py-20 bg-white dark:bg-slate-900 border-b border-slate-150 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 md:space-y-10">
          
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="text-left space-y-1 md:space-y-2">
              <span className="text-[10px] sm:text-xs font-bold text-brand-primary dark:text-brand-accent uppercase tracking-widest block">{t.expBadge}</span>
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">{t.expTitle}</h2>
              <p className="text-slate-500 text-xs sm:text-sm hidden sm:block">{t.expDesc}</p>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-80 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={t.searchPlaceholder}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 text-xs rounded-xl border border-slate-150 dark:border-slate-700 focus:outline-hidden focus:ring-1 focus:ring-brand-accent dark:text-slate-100"
              />
            </div>
          </div>

          {/* Filters Bar */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {[
              lang === "ar" ? "الكل" : "Tous",
              lang === "ar" ? "صحة" : "Santé",
              lang === "ar" ? "مالية" : "Finance",
              lang === "ar" ? "إدارة" : "Administration",
              lang === "ar" ? "متاجر" : "Commerces"
            ].map((sector) => {
              const filterVal = sectorMapping[sector] || "Tous";
              const isActive = filterSector === filterVal;
              return (
                <button
                  key={sector}
                  onClick={() => setFilterSector(filterVal)}
                  className={`
                    px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-bold rounded-full border transition cursor-pointer flex items-center gap-1.5
                    ${isActive
                      ? "bg-brand-primary border-brand-primary text-brand-accent shadow-md shadow-brand-primary/10"
                      : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
                    }
                  `}
                >
                  <span>{getSectorIcon(filterVal)}</span>
                  <span>{sector}</span>
                </button>
              );
            })}

            {/* Premium Physical Proximity Toggle Button */}
            <button
              onClick={handleSortByProximity}
              disabled={isLocating}
              className={`
                px-3 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-xs font-bold rounded-full border transition cursor-pointer flex items-center gap-1.5
                ${isSortedByProximity
                  ? "bg-brand-accent/20 border-brand-accent/50 text-brand-secondary dark:text-brand-accent shadow-xs"
                  : locatingError
                  ? "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400"
                  : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
                }
              `}
            >
              <MapPin className={`w-3.5 h-3.5 ${isLocating ? "animate-bounce" : ""}`} />
              <span>
                {isLocating
                  ? t.locatingText
                  : locatingError
                  ? t.locationErrorText
                  : isSortedByProximity
                  ? t.proximitySortActive
                  : t.useLocationBtn}
              </span>
              {isSortedByProximity && (
                <span className="w-1.5 h-1.5 bg-brand-accent rounded-full animate-ping"></span>
              )}
            </button>
          </div>

          {/* Grid of partner cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
            {filteredEstablishments.slice(0, visibleCount).map((est) => {
              const totalWaiting = est.services.reduce((acc, curr) => acc + curr.queue.filter(t => t.status === "waiting").length, 0);
              const avgWaitTime = est.services[0]?.avgWaitTime || 10;
              
              return (
                <motion.div
                  key={est.id}
                  whileHover={{ y: -5 }}
                  onClick={() => handleCardClick(est)}
                  className="bg-slate-50 dark:bg-slate-900/60 p-4 sm:p-5 rounded-2xl border border-slate-100 dark:border-slate-800/80 shadow-xs flex flex-col justify-between text-left cursor-pointer transition-all hover:border-brand-accent/50 group"
                >
                  <div className="space-y-3 sm:space-y-4">
                    {/* Sector & Rating row */}
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-bold bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-slate-500 dark:text-slate-300 px-2.5 py-1 rounded-full flex items-center gap-1">
                        <span>{getSectorIcon(est.sector)}</span>
                        <span>{lang === "ar" ? (est.sector === "Santé" ? "صحة" : est.sector === "Finance" ? "مالية" : est.sector === "Administration" ? "إدارة" : "متاجر") : est.sector}</span>
                      </span>
                      <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1 bg-white dark:bg-slate-800 px-2 py-1 rounded-full">
                        <Star className="w-3 h-3 text-yellow-500 fill-yellow-500" />
                        {est.rating}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h3 className="font-bold text-slate-800 dark:text-white text-base leading-tight group-hover:text-brand-secondary dark:group-hover:text-brand-accent transition-colors">{est.name}</h3>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p className="text-slate-400 text-xs flex items-center gap-1 font-semibold">
                          <MapPin className="w-3.5 h-3.5 text-brand-accent shrink-0" />
                          {est.location}
                        </p>
                        {userCoords && est.latitude !== undefined && est.longitude !== undefined && (
                          <span className="text-[10px] font-extrabold text-brand-secondary dark:text-brand-accent bg-brand-light dark:bg-brand-primary/40 px-2.5 py-0.5 rounded-full flex items-center gap-0.5 shrink-0 shadow-xs border border-brand-accent/20">
                            {t.distanceText.replace("{dist}", getDistance(userCoords.latitude, userCoords.longitude, est.latitude, est.longitude).toFixed(1))}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Services queue statuses */}
                    <div className="space-y-1.5 sm:space-y-2 pt-1 sm:pt-2">
                      <p className="text-[10px] uppercase tracking-wider font-bold text-slate-400 hidden sm:block">{t.realTimeGuichet}</p>
                      {est.services.map(s => {
                        const srvWaiting = s.queue.filter(t => t.status === "waiting").length;
                        return (
                          <div key={s.id} className="bg-white dark:bg-slate-950 p-2 sm:p-2.5 rounded-xl flex items-center justify-between text-xs border border-slate-100 dark:border-slate-900">
                            <span className="font-semibold text-slate-600 dark:text-slate-300 line-clamp-1">{s.name}</span>
                            <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] ${
                              srvWaiting > 3 
                                ? "bg-amber-100 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400" 
                                : "bg-brand-light dark:bg-brand-primary/30 text-brand-primary dark:text-brand-accent"
                            }`}>
                              {srvWaiting} {t.inQueue} ({s.prefix}-{String(s.currentNumber).padStart(3, "0")})
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-3 sm:pt-6 border-t border-slate-200/40 dark:border-slate-800/40 mt-3 sm:mt-6 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-brand-secondary dark:text-brand-accent" />
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">~{totalWaiting * avgWaitTime} {lang === "ar" ? "دقائق انتظار كلي" : t.globalWait}</span>
                    </div>
                    <span className="text-xs font-bold text-brand-primary dark:text-brand-accent group-hover:translate-x-1 transition-transform flex items-center gap-1">
                      {t.chooseBtn} <ChevronRight className={`w-3.5 h-3.5 ${lang === "ar" ? "rotate-180" : ""}`} />
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>


          {/* Show More / Less button */}
          {filteredEstablishments.length > 6 && (
            <div className="flex justify-center mt-8">
              <button
                onClick={() => setVisibleCount(prev => prev >= filteredEstablishments.length ? 6 : prev + 6)}
                className="px-6 py-3 bg-brand-primary dark:bg-brand-accent text-brand-accent dark:text-brand-primary font-bold text-xs rounded-xl shadow-md hover:bg-brand-secondary dark:hover:bg-brand-accent/80 transition-all cursor-pointer flex items-center gap-2 border border-brand-accent/25"
              >
                <span>{visibleCount >= filteredEstablishments.length ? t.showLess : t.showMore}</span>
                <ChevronRight className={`w-4 h-4 transition-transform ${visibleCount >= filteredEstablishments.length ? "-rotate-90" : "rotate-90"}`} />
              </button>
            </div>
          )}

        </div>
      </section>

      {/* 5. DYNAMIC STEPPER WORKSPACE */}
      <section id="booking-workspace" className="py-8 md:py-20 bg-slate-50 dark:bg-slate-950 border-b border-slate-150 dark:border-slate-900">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 md:space-y-8">
          
          <div className="text-center max-w-2xl mx-auto space-y-1.5 sm:space-y-2">
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">{t.stepperTitle}</h2>
            <p className="text-slate-500 text-xs sm:text-sm hidden sm:block">{t.stepperDesc}</p>
          </div>

          {/* Stepper progress indicator */}
          <Stepper 
            steps={t.steps} 
            mobileSteps={t.mobileSteps}
            currentStep={activeBooking.step} 
          />

          {/* Content panel corresponding to active step */}
          <div className="bg-white dark:bg-slate-900 p-4 sm:p-10 rounded-2xl sm:rounded-3xl border border-slate-100 dark:border-slate-800/80 shadow-md">
            
            <AnimatePresence mode="wait">
              {/* Step 0: Choose establishment */}
              {activeBooking.step === 0 && (
                <motion.div
                  key="step0"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className="space-y-6 text-center py-6"
                >
                  <Building className="w-12 h-12 text-brand-primary dark:text-brand-accent mx-auto" />
                  <div className="space-y-1">
                    <h3 className="font-bold text-slate-800 dark:text-white text-base">{t.step0NoSelection}</h3>
                    <p className="text-xs text-slate-400">{t.step0Desc}</p>
                  </div>
                  <a
                    href="#sectors-bento"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-primary hover:bg-brand-secondary text-brand-accent font-bold rounded-xl text-xs cursor-pointer border border-brand-accent/25"
                  >
                    <span>{t.step0Btn}</span>
                    <ArrowRight className={`w-4 h-4 ${lang === "ar" ? "rotate-180" : ""}`} />
                  </a>
                </motion.div>
              )}

              {/* Step 1: Choose Service / Guichet */}
              {activeBooking.step === 1 && activeBooking.est && (
                <motion.div
                  key="step1"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className="space-y-6 text-left"
                >
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-bold text-slate-400">{t.step1Title}</span>
                    <h3 className="font-black text-slate-900 dark:text-white text-lg">{activeBooking.est.name}</h3>
                    <p className="text-slate-400 text-xs flex items-center gap-1 font-semibold">
                      <MapPin className="w-4 h-4 text-brand-accent shrink-0" />
                      {activeBooking.est.location}
                    </p>
                  </div>

                  <div className="space-y-3">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">{t.step1Subtitle}</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {activeBooking.est.services.map((srv) => (
                        <div
                          key={srv.id}
                          onClick={() => {
                            setActiveBooking(prev => ({ ...prev, srv, step: 2 }));
                          }}
                          className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800/80 hover:border-brand-accent/30 dark:hover:border-brand-accent/30 transition cursor-pointer text-left space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm text-slate-800 dark:text-white">{srv.name}</span>
                            <span className="text-[10px] font-bold bg-brand-light dark:bg-brand-primary text-brand-primary dark:text-brand-accent px-2 py-0.5 rounded border border-brand-accent/20">
                              {srv.prefix}
                            </span>
                          </div>
                          <p className="text-slate-500 text-xs">
                            {t.avgWaitTimeText} <span className="font-bold text-slate-700 dark:text-slate-300">{srv.avgWaitTime} {t.minutesText}</span> {t.perPersonText}
                          </p>
                          <div className="pt-2 border-t border-slate-200/50 dark:border-slate-800/50 flex items-center justify-between text-[11px] text-slate-400 font-medium">
                            <span>{t.servedText} : {srv.prefix}-{String(srv.currentNumber).padStart(3, "0")}</span>
                            <span>{t.waitingText} : {srv.queue.filter(t => t.status === "waiting").length}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-between items-center pt-4">
                    <button
                      onClick={() => setActiveBooking(prev => ({ ...prev, est: null, srv: null, step: 0 }))}
                      className="text-xs font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {t.backText}
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Step 2: Register Form */}
              {activeBooking.step === 2 && activeBooking.est && activeBooking.srv && (
                <motion.div
                  key="step2"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  className="space-y-6 text-left"
                >
                  <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-[10px] uppercase font-bold text-slate-400">{t.step2Active}</span>
                    <h3 className="font-bold text-slate-900 dark:text-white text-base">{activeBooking.est.name}</h3>
                    <p className="text-slate-500 text-xs mt-0.5">{t.serviceText} : {activeBooking.srv.name}</p>
                  </div>

                  {/* Mode Selector */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">{t.formTypeLabel}</label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setFormType("live")}
                        className={`p-3.5 rounded-xl border font-bold text-xs transition cursor-pointer ${
                          formType === "live"
                            ? "bg-brand-primary border-brand-primary text-brand-accent shadow-md shadow-brand-primary/10"
                            : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {t.formTypeLive}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormType("appointment")}
                        className={`p-3.5 rounded-xl border font-bold text-xs transition cursor-pointer ${
                          formType === "appointment"
                            ? "bg-brand-primary border-brand-primary text-brand-accent shadow-md shadow-brand-primary/10"
                            : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {t.formTypeAppointment}
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleJoinQueue} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Name */}
                      <div className="flex flex-col gap-1.5 text-left">
                        <label className="text-xs font-bold text-slate-500">{t.formNameLabel} <span className="text-red-500">*</span></label>
                        <input
                          type="text"
                          required
                          placeholder={t.formNamePlaceholder}
                          value={formName}
                          onChange={(e) => setFormName(e.target.value)}
                          className="px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs border border-slate-150 dark:border-slate-750 focus:outline-hidden focus:ring-1 focus:ring-brand-accent dark:text-slate-100"
                        />
                      </div>

                      {/* Phone */}
                      <div className="flex flex-col gap-1.5 text-left">
                        <label className="text-xs font-bold text-slate-500">{t.formPhoneLabel} <span className="text-red-500">*</span></label>
                        <input
                          type="tel"
                          required
                          placeholder={t.formPhonePlaceholder}
                          value={formPhone}
                          onChange={(e) => setFormPhone(e.target.value)}
                          className="px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs border border-slate-150 dark:border-slate-750 focus:outline-hidden focus:ring-1 focus:ring-brand-accent dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Alert Offset Option */}
                      <div className="flex flex-col gap-1.5 text-left">
                        <label className="text-xs font-bold text-slate-500">{t.formAlertLabel}</label>
                        <select
                          value={formAlert}
                          onChange={(e) => setFormAlert(Number(e.target.value))}
                          className="px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs border border-slate-150 dark:border-slate-750 focus:outline-hidden focus:ring-1 focus:ring-brand-accent dark:text-slate-100 cursor-pointer"
                        >
                          <option value="1">{t.formAlert1}</option>
                          <option value="2">{t.formAlert2}</option>
                          <option value="3">{t.formAlert3}</option>
                          <option value="5">{t.formAlert5}</option>
                        </select>
                      </div>

                      {/* Conditional Appointment Slot Selection */}
                      {formType === "appointment" && (
                        <div className="flex flex-col gap-1.5 text-left">
                          <label className="text-xs font-bold text-slate-500">{t.formAppointmentLabel}</label>
                          <select
                            value={formAppointment}
                            onChange={(e) => setFormAppointment(e.target.value)}
                            className="px-3 py-2.5 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs border border-slate-150 dark:border-slate-750 focus:outline-hidden focus:ring-1 focus:ring-brand-accent dark:text-slate-100 cursor-pointer"
                          >
                            <option value="16:30">{lang === "ar" ? "بعد الظهر - 16:30" : "Cet après-midi - 16:30"}</option>
                            <option value="17:00">{lang === "ar" ? "بعد الظهر - 17:00" : "Cet après-midi - 17:00"}</option>
                            <option value="17:30">{lang === "ar" ? "بعد الظهر - 17:30" : "Cet après-midi - 17:30"}</option>
                            <option value="09:00">{lang === "ar" ? "صباح الغد - 09:00" : "Demain matin - 09:00"}</option>
                            <option value="09:30">{lang === "ar" ? "صباح الغد - 09:30" : "Demain matin - 09:30"}</option>
                            <option value="10:00">{lang === "ar" ? "صباح الغد - 10:00" : "Demain matin - 10:00"}</option>
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="pt-4 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setActiveBooking(prev => ({ ...prev, step: 1 }))}
                        className="text-xs font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {t.formBackBtn}
                      </button>

                      <button
                        type="submit"
                        className="px-6 py-3 bg-brand-primary hover:bg-brand-secondary text-brand-accent font-bold rounded-xl text-xs tracking-tight shadow-md transition cursor-pointer border border-brand-accent/20"
                      >
                        {t.formSubmitBtn}
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}

              {/* Step 3: View generated UserTicket */}
              {activeBooking.step === 3 && activeBooking.completedTicketId && (
                <motion.div
                  key="step3"
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  className="space-y-4"
                >
                  <div className="flex items-center justify-center gap-2 text-brand-primary dark:text-brand-accent font-bold text-sm">
                    <CheckCircle className="w-5 h-5 text-brand-accent" />
                    <span>{t.successMsg}</span>
                  </div>

                  <UserTicket 
                    ticketId={activeBooking.completedTicketId} 
                    lang={lang}
                    onCancelSuccess={() => {
                      setActiveTicketId(null);
                      setActiveBooking({
                        est: null,
                        srv: null,
                        step: 0,
                        completedTicketId: null
                      });
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>

          </div>

        </div>
      </section>

      {/* 6. SYSTEM INSTRUCTIONS AND CUSTOMER FAQS */}
      <section className="py-8 md:py-20 bg-white dark:bg-slate-900 hidden md:block">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">{t.faqTitle}</h2>
            <p className="text-slate-500 text-xs sm:text-sm">{t.faqDesc}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 text-left">
            
            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">{t.faqQ1}</h4>
              <p className="text-slate-500 text-xs leading-relaxed">{t.faqA1}</p>
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">{t.faqQ2}</h4>
              <p className="text-slate-500 text-xs leading-relaxed font-semibold">{t.faqA2}</p>
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">{t.faqQ3}</h4>
              <p className="text-slate-500 text-xs leading-relaxed">{t.faqA3}</p>
            </div>

            <div className="space-y-1.5">
              <h4 className="font-bold text-slate-800 dark:text-white text-sm">{t.faqQ4}</h4>
              <p className="text-slate-500 text-xs leading-relaxed">{t.faqA4}</p>
            </div>

          </div>

        </div>
      </section>

      {/* RaniJay Footer */}
      <footer className="bg-slate-900 text-white py-12 border-t border-slate-800 text-left">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-4 col-span-2">
            <img 
              src="https://i.postimg.cc/CL1f1SyN/Rani-Jay.png" 
              alt="RaniJay Logo" 
              className="h-10 w-auto object-contain brightness-0 invert"
            />
            <p className="text-slate-400 text-xs leading-relaxed max-w-sm font-semibold">
              {t.footerDesc}
            </p>
          </div>
          <div>
            <h4 className="font-bold text-sm mb-3 text-brand-accent">{t.footerCol1Title}</h4>
            <ul className="space-y-2 text-xs text-slate-400 font-semibold">
              <li><a href="#sectors-bento" className="hover:text-white">{lang === "ar" ? "الشركاء العاصميون" : "Partenaires d'Alger"}</a></li>
              <li><a href="#booking-workspace" className="hover:text-white">{lang === "ar" ? "قطع تذكرتي" : "Prendre mon Ticket"}</a></li>
              <li><a href="#phases-road" className="hover:text-white">{lang === "ar" ? "مراحل الانتشار" : "Phases de Déploiement"}</a></li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold text-sm mb-3 text-brand-accent">{t.footerCol2Title}</h4>
            <ul className="space-y-2 text-xs text-slate-400 font-semibold">
              <li><button onClick={() => handleRoleToggle("merchant")} className="hover:text-white text-left cursor-pointer">{t.merchantPortal}</button></li>
              <li><a href="#" className="hover:text-white">{t.footerDemo}</a></li>
              <li><a href="#" className="hover:text-white">{t.footerSupport}</a></li>
            </ul>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 mt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>{t.footerRights}</p>
          <div className="flex gap-4">
            <a href="#" className="hover:text-slate-300">{t.footerLegal}</a>
            <a href="#" className="hover:text-slate-300">{t.footerPrivacy}</a>
          </div>
        </div>
      </footer>

      {/* PASSWORD MODAL FOR PRO ACCESS */}
      <AnimatePresence>
        {showPasswordModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowPasswordModal(false)}
              className="absolute inset-0 bg-slate-950/85 backdrop-blur-md"
            />

            {/* Modal Body */}
            <motion.div
              initial={{ scale: 0.95, y: 15, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.95, y: 15, opacity: 0 }}
              transition={{ type: "spring", duration: 0.4 }}
              className="relative w-full max-w-sm overflow-hidden bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl p-6 sm:p-8 space-y-6 text-left"
              dir={lang === "ar" ? "rtl" : "ltr"}
            >
              {/* Header */}
              <div className="space-y-2">
                <div className="w-12 h-12 bg-brand-primary border border-brand-accent/30 rounded-2xl flex items-center justify-center text-brand-accent">
                  <ShieldCheck className="w-6 h-6 animate-pulse" />
                </div>
                <h3 className="text-xl font-extrabold text-white tracking-tight">
                  {t.passwordRequired}
                </h3>
                <p className="text-xs text-slate-400">
                  {lang === "ar" 
                    ? "الرجاء إدخال كلمة مرور فضاء المهنيين للوصول إلى لوحة التحكم."
                    : "Veuillez entrer le mot de passe de l'espace pro pour accéder au panneau."}
                </p>
              </div>

              {/* Form */}
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <div className="space-y-2">
                  <input
                    type="password"
                    placeholder={t.passwordPlaceholder}
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      setPasswordError(false);
                    }}
                    className={`w-full px-4 py-3 bg-slate-950 text-white border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-accent transition-all ${
                      passwordError ? "border-red-500 focus:ring-red-500" : "border-slate-800 focus:ring-brand-accent"
                    }`}
                    autoFocus
                  />
                  {passwordError && (
                    <p className="text-xs text-red-500 font-bold flex items-center gap-1.5 animate-pulse">
                      <span>⚠️</span> {t.passwordError}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPasswordModal(false)}
                    className="flex-1 px-4 py-2.5 bg-slate-800 hover:bg-slate-750 text-slate-300 font-bold text-xs rounded-xl border border-slate-700 transition cursor-pointer text-center"
                  >
                    {t.passwordCancel}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 px-4 py-2.5 bg-brand-accent text-brand-primary hover:bg-brand-accent/80 font-bold text-xs rounded-xl transition cursor-pointer text-center"
                  >
                    {t.passwordSubmit}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 3. SERVER-SIDE CHAT WIDGET INTEGRATION */}
      <AIChat lang={lang} />

    </div>
  );
}
