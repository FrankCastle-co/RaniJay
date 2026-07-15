import React, { useState, useEffect } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";
import { Users, Clock, Smile, UserCheck, UserX, Volume2, Calendar, LayoutDashboard, BarChart3, Settings, Play, CheckCircle2, ChevronRight, Building, ShieldAlert, FileDown } from "lucide-react";
import { motion } from "motion/react";
import { Establishment, Ticket } from "../types";
import { translations } from "../translations";

interface MerchantDashboardProps {
  lang?: "fr" | "ar";
}

export const MerchantDashboard: React.FC<MerchantDashboardProps> = ({ lang = "fr" }) => {
  const [establishments, setEstablishments] = useState<Establishment[]>([]);
  const [selectedEstId, setSelectedEstId] = useState<string>("");
  const [selectedSrvId, setSelectedSrvId] = useState<string>("");
  const [selectedGuichet, setSelectedGuichet] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"dashboard" | "analytics">("dashboard");
  const [analytics, setAnalytics] = useState<any>(null);
  
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const t = translations[lang];

  // Load Establishments list
  const fetchEstablishments = async (isPoll = false) => {
    try {
      const res = await fetch("/api/queues");
      const data: Establishment[] = await res.json();
      setEstablishments(data);
      
      // Default selections if not set
      if (data.length > 0 && !selectedEstId) {
        setSelectedEstId(data[0].id);
        if (data[0].services.length > 0) {
          setSelectedSrvId(data[0].services[0].id);
          if (data[0].services[0].activeGuichets.length > 0) {
            setSelectedGuichet(data[0].services[0].activeGuichets[0]);
          }
        }
      }
      
      if (!isPoll) setLoading(false);
    } catch (err) {
      console.error(err);
      if (!isPoll) setLoading(false);
    }
  };

  // Poll establishments state every 5 seconds to match simulator
  useEffect(() => {
    fetchEstablishments();
    const interval = setInterval(() => fetchEstablishments(true), 5000);
    return () => clearInterval(interval);
  }, [selectedEstId]);

  // Load Analytics
  useEffect(() => {
    if (selectedEstId) {
      fetch(`/api/merchant/analytics/${selectedEstId}`)
        .then(res => res.json())
        .then(data => setAnalytics(data))
        .catch(err => console.error(err));
    }
  }, [selectedEstId]);

  // Sync currently active called ticket for this specific counter
  const currentEst = establishments.find(e => e.id === selectedEstId);
  const currentSrv = currentEst?.services.find(s => s.id === selectedSrvId);
  const waitingTickets = currentSrv?.queue.filter(t => t.status === "waiting") || [];
  const calledTicket = currentSrv?.queue.find(t => t.status === "called" && t.guichet === selectedGuichet) || null;

  const handleAction = async (action: "call_next" | "complete" | "noshow", ticketId?: string) => {
    if (actionLoading) return;
    setActionLoading(true);

    try {
      const res = await fetch("/api/merchant/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          establishmentId: selectedEstId,
          serviceId: selectedSrvId,
          action,
          ticketId: ticketId || calledTicket?.id,
          guichet: selectedGuichet
        })
      });
      const data = await res.json();
      
      // Play a quick counter notification sound
      if (action === "call_next" && data.ticket) {
        speakCall(data.ticket.number);
      }

      await fetchEstablishments(true);
    } catch (err) {
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  // Voice synthesis: Call ticket aloud in French/Arabic (simulation)
  const speakCall = (ticketNumber: string) => {
    try {
      if ('speechSynthesis' in window) {
        const text = lang === "ar"
          ? `رقم التذكرة ${ticketNumber.replace("-", " ")}، يرجى التقدم إلى الشباك ${selectedGuichet}`
          : `Ticket numéro ${ticketNumber.replace("-", " ")}, veuillez vous présenter au ${selectedGuichet}`;
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = lang === "ar" ? "ar-SA" : "fr-FR";
        utterance.rate = 0.95;
        window.speechSynthesis.speak(utterance);
      }
    } catch (e) {
      console.log("Speech failed");
    }
  };

  // Compile and download queue analytics and daily usage data as a CSV file
  const handleExportCSV = () => {
    if (!currentEst) return;

    let csvContent = "\uFEFF"; // Byte Order Mark for Excel Arabic/French character encoding compatibility

    // Header/Metadata
    csvContent += `RaniJay Queue Management Algeria - Analytics & Daily Usage Export\n`;
    csvContent += `Establishment,"${currentEst.name.replace(/"/g, '""')}"\n`;
    csvContent += `Location,"${currentEst.location.replace(/"/g, '""')}"\n`;
    csvContent += `Date of Export,${new Date().toLocaleString()}\n\n`;

    // Core KPIs
    csvContent += `--- CORE ANALYTICS SUMMARY ---\n`;
    csvContent += `Metric,Value\n`;
    csvContent += `Average Wait Time,${analytics?.avgWaitTime || "14"} min\n`;
    csvContent += `Peak Hour,${analytics?.peakHour || "10:00 - 12:30"}\n`;
    csvContent += `Satisfaction Rate,${analytics?.satisfactionRate || "94"}%\n`;
    csvContent += `No-Show Rate,${analytics?.noShowRate || "4"}%\n\n`;

    // Daily Usage (Hourly Load)
    csvContent += `--- DAILY USAGE (HOURLY CLIENT VOLUME) ---\n`;
    csvContent += `Hour,Volume of Clients\n`;
    if (analytics?.hourlyLoads && Array.isArray(analytics.hourlyLoads)) {
      analytics.hourlyLoads.forEach((hl: any) => {
        csvContent += `${hl.hour},${hl.clients}\n`;
      });
    } else {
      csvContent += `08:00,12\n10:00,45\n12:00,30\n14:00,25\n16:00,38\n18:00,15\n`;
    }
    csvContent += `\n`;

    // Weekly wait times
    csvContent += `--- WEEKLY WAIT TIMES ---\n`;
    csvContent += `Day,Avg Wait Time (min)\n`;
    if (analytics?.weeklyWaitTimes && Array.isArray(analytics.weeklyWaitTimes)) {
      analytics.weeklyWaitTimes.forEach((ww: any) => {
        csvContent += `${ww.day},${ww.min}\n`;
      });
    } else {
      csvContent += `Dim,18\nLun,16\nMar,13\nMer,11\nJeu,21\n`;
    }
    csvContent += `\n`;

    // Active Queue Tickets Details
    csvContent += `--- CURRENT ACTIVE QUEUE TICKETS ---\n`;
    csvContent += `Service,Ticket Number,Client Name,Phone,Status,Joined At,Appointment Time\n`;
    let ticketCount = 0;
    currentEst.services.forEach(srv => {
      if (srv.queue && Array.isArray(srv.queue)) {
        srv.queue.forEach(t => {
          const joinedStr = t.joinedAt ? new Date(t.joinedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "N/A";
          const appTime = t.appointmentTime || "Walk-in";
          const nameEscaped = `"${t.name.replace(/"/g, '""')}"`;
          const srvNameEscaped = `"${srv.name.replace(/"/g, '""')}"`;
          csvContent += `${srvNameEscaped},${t.number},${nameEscaped},${t.phone},${t.status},${joinedStr},${appTime}\n`;
          ticketCount++;
        });
      }
    });

    if (ticketCount === 0) {
      csvContent += `No active tickets in queue.,,,,,\n`;
    }

    // Download CSV
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `ranijay_analytics_${currentEst.id}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] text-center" dir={lang === "ar" ? "rtl" : "ltr"}>
        <div className="w-12 h-12 border-4 border-brand-accent border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-sm text-slate-500 font-semibold">{lang === "ar" ? "جاري تحميل بوابة المهنيين..." : "Chargement du portail professionnel RaniJay..."}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-6 lg:p-10" dir={lang === "ar" ? "rtl" : "ltr"}>
      
      {/* Top Professional Banner */}
      <div className="max-w-7xl mx-auto mb-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-150 dark:border-slate-800 shadow-xs">
        <div className="space-y-1 text-left">
          <div className="flex items-center gap-2 text-brand-accent font-semibold text-xs tracking-wider uppercase">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-ping"></span>
            {lang === "ar" ? "لوحة تحكم المؤسسة" : "Tableau de Bord Établissement"}
          </div>
          <h1 className="text-2xl font-bold text-brand-primary dark:text-white tracking-tight">{t.merchantTitle}</h1>
          <p className="text-slate-500 text-xs">{t.merchantSub}</p>
        </div>

        {/* Dynamic Branch Selector Grid */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-col text-left">
            <span className="text-[10px] uppercase font-bold text-slate-400 mb-1 flex items-center gap-1">
              <Building className="w-3.5 h-3.5 text-brand-secondary" /> {t.merchantSelectEst}
            </span>
            <select
              value={selectedEstId}
              onChange={(e) => {
                const est = establishments.find(es => es.id === e.target.value);
                setSelectedEstId(e.target.value);
                if (est && est.services.length > 0) {
                  setSelectedSrvId(est.services[0].id);
                  if (est.services[0].activeGuichets.length > 0) {
                    setSelectedGuichet(est.services[0].activeGuichets[0]);
                  }
                }
              }}
              className="bg-slate-100 dark:bg-slate-800 border-none rounded-xl text-xs px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-200 outline-hidden min-w-[180px] cursor-pointer"
            >
              {establishments.map(e => (
                <option key={e.id} value={e.id}>{e.name} ({e.location})</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col text-left">
            <span className="text-[10px] uppercase font-bold text-slate-400 mb-1 flex items-center gap-1">
              <Settings className="w-3.5 h-3.5 text-brand-secondary" /> {t.merchantSelectSrv}
            </span>
            <select
              value={selectedSrvId}
              onChange={(e) => {
                setSelectedSrvId(e.target.value);
                const srv = currentEst?.services.find(s => s.id === e.target.value);
                if (srv && srv.activeGuichets.length > 0) {
                  setSelectedGuichet(srv.activeGuichets[0]);
                }
              }}
              className="bg-slate-100 dark:bg-slate-800 border-none rounded-xl text-xs px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-200 outline-hidden min-w-[150px] cursor-pointer"
            >
              {currentEst?.services.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col text-left">
            <span className="text-[10px] uppercase font-bold text-slate-400 mb-1 flex items-center gap-1">
              <Volume2 className="w-3.5 h-3.5 text-brand-secondary" /> {lang === "ar" ? "الشباك الحالي :" : "Guichet / Cabinet"}
            </span>
            <select
              value={selectedGuichet}
              onChange={(e) => setSelectedGuichet(e.target.value)}
              className="bg-slate-100 dark:bg-slate-800 border-none rounded-xl text-xs px-3 py-2.5 font-semibold text-slate-800 dark:text-slate-200 outline-hidden min-w-[120px] cursor-pointer"
            >
              {currentSrv?.activeGuichets.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Grid Workspace */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* LEFT TWO COLUMNS: Tab Navigation, Guichet Control & Queue Listing */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Tab buttons & Export Button */}
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-1.5 flex-wrap gap-3">
            <div className="flex gap-1">
              <button
                onClick={() => setActiveTab("dashboard")}
                className={`flex items-center gap-2 pb-3 px-4 font-bold text-sm border-b-2 transition cursor-pointer ${
                  activeTab === "dashboard"
                    ? "border-brand-primary text-brand-primary dark:border-brand-accent dark:text-brand-accent"
                    : "border-transparent text-slate-400 hover:text-slate-600"
                }`}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>{lang === "ar" ? "إدارة الطابور" : "Gestion de la file"}</span>
              </button>
              <button
                onClick={() => setActiveTab("analytics")}
                className={`flex items-center gap-2 pb-3 px-4 font-bold text-sm border-b-2 transition cursor-pointer ${
                  activeTab === "analytics"
                    ? "border-brand-primary text-brand-primary dark:border-brand-accent dark:text-brand-accent"
                    : "border-transparent text-slate-400 hover:text-slate-600"
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>{lang === "ar" ? "التحليلات والأداء" : "Analytique & Performances"}</span>
              </button>
            </div>

            {/* Premium Export CSV Button */}
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-2 px-4 py-2 bg-brand-accent/20 hover:bg-brand-accent/30 text-brand-secondary dark:text-brand-accent font-bold rounded-xl text-xs transition cursor-pointer border border-brand-accent/20 hover:border-brand-accent/40 shadow-xs mb-2"
            >
              <FileDown className="w-4 h-4 text-brand-accent" />
              <span>{t.exportBtn}</span>
            </button>
          </div>

          {activeTab === "dashboard" ? (
            <div className="space-y-6">
              
              {/* COUNTER CONTROLS (THE MOST SENSITIVE CARD) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-2xl shadow-xs space-y-6">
                <div className="flex items-center justify-between border-b border-slate-50 dark:border-slate-800 pb-4">
                  <div className="text-left">
                    <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-brand-accent"></span>
                      {lang === "ar" ? "الشباك النشط :" : "Guichet Actif :"} <span className="text-brand-primary dark:text-brand-accent">{selectedGuichet}</span>
                    </h3>
                    <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-wider font-semibold">{currentEst?.name} | {currentSrv?.name}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold px-3 py-1 bg-brand-light dark:bg-brand-primary/40 text-brand-primary dark:text-brand-accent rounded-full">
                      {waitingTickets.length} {lang === "ar" ? "في الانتظار" : "en attente"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center py-2">
                  {/* Now Serving Ticket Panel */}
                  <div className="space-y-2 text-center p-6 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-100 dark:border-slate-800/80">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">{t.merchantCurrentCall}</span>
                    {calledTicket ? (
                      <div className="space-y-2">
                        <h2 className="text-5xl font-black text-brand-primary dark:text-brand-accent tracking-tight font-mono">{calledTicket.number}</h2>
                        <p className="text-xs font-bold text-slate-700 dark:text-slate-300">{calledTicket.name}</p>
                        <p className="text-[10px] text-slate-400">{lang === "ar" ? "الهاتف :" : "Téléphone:"} {calledTicket.phone}</p>
                      </div>
                    ) : (
                      <div className="py-6 space-y-1">
                        <p className="text-slate-400 text-sm font-semibold">{lang === "ar" ? "لا يوجد تذكرة مستدعاة حالياً" : "Aucun ticket appelé"}</p>
                        <p className="text-[10px] text-slate-400">{lang === "ar" ? "اضغط على استدعاء التالي لتحديث الطابور" : "Cliquez sur Appeler le Suivant pour faire avancer la file."}</p>
                      </div>
                    )}
                  </div>

                  {/* Actions Column */}
                  <div className="flex flex-col gap-3">
                    <button
                      onClick={() => handleAction("call_next")}
                      disabled={actionLoading}
                      className="w-full flex items-center justify-center gap-2 py-4 bg-brand-primary hover:bg-brand-secondary text-brand-accent font-bold rounded-2xl shadow-lg shadow-brand-primary/10 hover:shadow-brand-accent/20 transition cursor-pointer text-sm border border-brand-accent/35"
                    >
                      <Play className="w-5 h-5 fill-brand-accent text-brand-accent" />
                      <span>{t.merchantCallNext}</span>
                    </button>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => handleAction("complete")}
                        disabled={!calledTicket || actionLoading}
                        className="flex items-center justify-center gap-1.5 py-3 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs transition cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                      >
                        <UserCheck className="w-4 h-4 text-brand-accent" />
                        <span>{lang === "ar" ? "إكمال" : "Terminer"}</span>
                      </button>

                      <button
                        onClick={() => handleAction("noshow")}
                        disabled={!calledTicket || actionLoading}
                        className="flex items-center justify-center gap-1.5 py-3 bg-red-50 hover:bg-red-100 dark:bg-red-950/20 dark:hover:bg-red-950/40 border border-red-100 dark:border-red-900/40 text-red-600 dark:text-red-400 font-bold rounded-xl text-xs transition cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                      >
                        <UserX className="w-4 h-4" />
                        <span>{lang === "ar" ? "غائب" : "Absent"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* REAL-TIME QUEUE LISTING */}
              <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-2xl shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-800 dark:text-white text-base text-left">{lang === "ar" ? `قائمة الانتظار في الوقت الفعلي (${waitingTickets.length} أفراد)` : `File d'attente en temps réel (${waitingTickets.length} personnes)`}</h3>
                  <p className="text-[10px] text-slate-400">{lang === "ar" ? "تزامن تلقائي" : "Se synchronise automatiquement"}</p>
                </div>

                {waitingTickets.length > 0 ? (
                  <div className="overflow-hidden border border-slate-50 dark:border-slate-800 rounded-xl divide-y divide-slate-50 dark:divide-slate-800">
                    {waitingTickets.map((t, idx) => (
                      <div key={t.id} className="p-4 bg-white dark:bg-slate-900 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 flex items-center justify-between gap-4 transition-all duration-300">
                        <div className="flex items-center gap-4">
                          <span className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-slate-500 text-xs">
                            {idx + 1}
                          </span>
                          <div className="space-y-0.5 text-left">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-brand-primary dark:text-brand-accent text-sm bg-brand-light/30 dark:bg-slate-800 px-2 py-0.5 rounded">
                                {t.number}
                              </span>
                              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{t.name}</span>
                            </div>
                            <p className="text-[10px] text-slate-400">{lang === "ar" ? "الهاتف :" : "Téléphone :"} {t.phone} | {lang === "ar" ? "انضم في :" : "Rejoint à :"} {new Date(t.joinedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {t.appointmentTime && (
                            <span className="text-[9px] font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-100 dark:border-blue-900/30 px-2 py-0.5 rounded">
                              {lang === "ar" ? "موعد محدد :" : "Rendez-vous :"} {t.appointmentTime}
                            </span>
                          )}
                          <span className="text-[10px] font-medium text-slate-500">
                            ~{idx * (currentSrv?.avgWaitTime || 10)} {lang === "ar" ? "دقيقة انتظار مقدرة" : "min d'attente"}
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-300" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-12 text-center bg-slate-50 dark:bg-slate-950 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                    <CheckCircle2 className="w-10 h-10 text-brand-accent mx-auto mb-2" />
                    <p className="text-slate-700 dark:text-slate-300 font-semibold text-sm">{lang === "ar" ? "لا يوجد زوار في الانتظار" : "Aucun client en attente"}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">{lang === "ar" ? "طابور الانتظار الافتراضي فارغ تماماً حالياً." : `La file d'attente virtuelle pour ${currentSrv?.name} est vide.`}</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            
            // ANALYTICS TAB PAGE
            <div className="space-y-6">
              
              {/* Main Quick Analytics Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-5 rounded-2xl shadow-xs space-y-2">
                  <span className="text-[10px] uppercase font-semibold text-slate-400 flex items-center gap-1">
                    <Clock className="w-4 h-4 text-brand-accent" /> {lang === "ar" ? "متوسط وقت الانتظار" : "Temps Moyen d'Attente"}
                  </span>
                  <p className="text-3xl font-black text-brand-primary dark:text-white tracking-tight">{analytics?.avgWaitTime} {lang === "ar" ? "دقائق" : "min"}</p>
                  <p className="text-[10px] text-brand-secondary">-12% par rapport au mois dernier</p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-5 rounded-2xl shadow-xs space-y-2">
                  <span className="text-[10px] uppercase font-semibold text-slate-400 flex items-center gap-1">
                    <Calendar className="w-4 h-4 text-brand-accent" /> {lang === "ar" ? "ساعات الذروة" : "Heure de Pointe"}
                  </span>
                  <p className="text-lg font-bold text-slate-900 dark:text-white tracking-tight">{analytics?.peakHour}</p>
                  <p className="text-[10px] text-brand-secondary">{lang === "ar" ? "الأحد والخميس بشكل أساسي" : "Principalement le Dimanche et Jeudi"}</p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-5 rounded-2xl shadow-xs space-y-2">
                  <span className="text-[10px] uppercase font-semibold text-slate-400 flex items-center gap-1">
                    <Smile className="w-4 h-4 text-brand-accent" /> {lang === "ar" ? "معدل عدم الحضور (No-Show)" : "Taux de No-Show"}
                  </span>
                  <p className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">{analytics?.noShowRate}%</p>
                  <p className="text-[10px] text-brand-secondary">{lang === "ar" ? "المعدل الوطني : 14%" : "Moyenne nationale : 14%"}</p>
                </div>
              </div>

              {/* Area Chart: Hourly loads */}
              <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-2xl shadow-xs space-y-4 text-left">
                <div>
                  <h4 className="font-bold text-slate-800 dark:text-white text-sm">{lang === "ar" ? "الكثافة والاقبال حسب الساعات" : "Affluence par heure (Volume clients)"}</h4>
                  <p className="text-[10px] text-slate-400">{lang === "ar" ? "وزّع الموارد والوكلاء بالتوافق مع ساعات الذروة" : "Optimisez vos effectifs en fonction des pics de fréquentation"}</p>
                </div>
                <div className="h-64 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analytics?.hourlyLoads} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="colorClients" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#65DCD5" stopOpacity={0.4}/>
                          <stop offset="95%" stopColor="#321E48" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="hour" fontSize={10} tickLine={false} />
                      <YAxis fontSize={10} tickLine={false} />
                      <Tooltip />
                      <Area type="monotone" dataKey="clients" stroke="#65DCD5" strokeWidth={2} fillOpacity={1} fill="url(#colorClients)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Bar Chart: Weekly loads */}
              <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-2xl shadow-xs space-y-4 text-left">
                <div>
                  <h4 className="font-bold text-slate-800 dark:text-white text-sm">{lang === "ar" ? "متوسط الانتظار الأسبوعي (دقائق)" : "Attente Moyenne Hebdomadaire (Minutes)"}</h4>
                  <p className="text-[10px] text-slate-400">{lang === "ar" ? "الأحد والخميس لا يزالان يمثلان الضغط الأكبر في الجزائر" : "Le Dimanche et Jeudi restent les jours d'attente intense en Algérie"}</p>
                </div>
                <div className="h-64 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics?.weeklyWaitTimes} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="day" fontSize={10} tickLine={false} />
                      <YAxis fontSize={10} tickLine={false} />
                      <Tooltip />
                      <Bar dataKey="min" fill="#43637E" radius={[4, 4, 0, 0]} barSize={35} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

            </div>
          )}

        </div>

        {/* RIGHT SIDEBAR: Live Queue Summary (Bento Box style) & Best Practices */}
        <div className="space-y-6">
          
          {/* Active Counters Info Panel */}
          <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-6 rounded-2xl shadow-xs space-y-4 text-left">
            <h3 className="font-bold text-slate-800 dark:text-white text-sm">{lang === "ar" ? "الشبابيك النشطة لراني جاي" : "Guichets RaniJay Actifs"}</h3>
            <div className="space-y-3">
              {currentEst?.services.map(s => (
                <div key={s.id} className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl space-y-2 border border-slate-100 dark:border-slate-900">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs text-slate-800 dark:text-slate-100">{s.name}</span>
                    <span className="text-[10px] bg-brand-accent/20 text-brand-secondary dark:text-brand-accent px-2 py-0.5 rounded font-mono font-bold">{s.prefix}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>{lang === "ar" ? "مستدعى :" : "Servi :"} {s.prefix}-{String(s.currentNumber).padStart(3, "0")}</span>
                    <span>{lang === "ar" ? "الأخير :" : "Dernier :"} {s.prefix}-{String(s.lastNumber).padStart(3, "0")}</span>
                  </div>
                  {/* Indicators */}
                  <div className="flex flex-wrap gap-1 mt-1">
                    {s.activeGuichets.map(g => (
                      <span key={g} className="text-[9px] px-2 py-0.5 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded-sm border border-slate-100 dark:border-slate-800 font-medium">
                        🖥️ {g}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Operational Best Practices for Staff */}
          <div className="bg-gradient-to-br from-brand-primary to-brand-secondary text-slate-100 p-6 rounded-2xl shadow-xl space-y-4 text-left">
            <h3 className="font-bold text-white text-sm flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-brand-accent animate-pulse" />
              {lang === "ar" ? "تأثير راني جاي على المؤسسة" : "Impact RaniJay Établissement"}
            </h3>
            <div className="space-y-3 text-xs leading-relaxed text-slate-200">
              <p>
                🤝 <span className="font-semibold text-white">{lang === "ar" ? "تفريغ قاعة الانتظار :" : "Salle d'attente vidée :"}</span> {lang === "ar" ? "عن طريق تشجيع العملاء على قطع التذاكر عن بعد، فإنك تقضي على الطوابير الفعلية الخانقة تماماً." : "En encourageant les clients à s'enregistrer à distance, vous réduisez le stress d'attente et fluidifiez l'ambiance."}
              </p>
              <p>
                📢 <span className="font-semibold text-white">{lang === "ar" ? "التنبيه التلقائي بـ SMS :" : "Rappel automatique :"}</span> {lang === "ar" ? "يقوم نظام راني جاي بإرسال تنبيهات تلقائية للعميل عند اقتراب دوره. لا حاجة للمناداة بصوت عالٍ." : "RaniJay prévient les clients par notification quand leur tour approche. Pas besoin de crier les noms."}
              </p>
              <p>
                📊 <span className="font-semibold text-white">{lang === "ar" ? "تعديل توزيع الوكلاء :" : "Ajustement d'effectifs :"}</span> {lang === "ar" ? "راجع صفحة التحليلات صباحاً لتوزيع العملاء والوكلاء حسب أوقات الذروة لتسريع وتيرة العمل." : "Consultez la page d'Analytique le matin pour distribuer vos agents sur les guichets aux heures de pointe estimées."}
              </p>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};
