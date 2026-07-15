import React, { useState, useEffect } from "react";
import { QRCode } from "./QRCode";
import { Clock, Users, ArrowRightLeft, Trash2, ChevronRight, AlertTriangle, Bell, Smartphone, ShieldCheck, Hourglass } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { TicketDetailsResponse } from "../types";
import { translations } from "../translations";

interface UserTicketProps {
  ticketId: string;
  onCancelSuccess: () => void;
  lang?: "fr" | "ar";
}

export const UserTicket: React.FC<UserTicketProps> = ({ ticketId, onCancelSuccess, lang = "fr" }) => {
  const [details, setDetails] = useState<TicketDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notificationShown, setNotificationShown] = useState(false);
  const [alertSMS, setAlertSMS] = useState<string | null>(null);
  
  // Custom in-app modal and toast alert states
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const t = translations[lang];

  // Auto-clear toast alert notifications after 4 seconds
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  // Poll ticket status every 4 seconds to reflect the simulator's movements!
  useEffect(() => {
    let active = true;

    const fetchStatus = async () => {
      try {
        const res = await fetch(`/api/queues/ticket/${ticketId}`);
        if (!res.ok) throw new Error("Ticket introuvable");
        const data: TicketDetailsResponse = await res.json();
        
        if (active) {
          setDetails(data);
          setLoading(false);
          setError(null);

          // Check if user is close to their turn according to alertOffset threshold
          const alertThreshold = data.ticket.alertOffset || 2;
          if (
            data.position <= alertThreshold && 
            data.position > 0 && 
            data.ticket.status === "waiting" && 
            !notificationShown
          ) {
            triggerNotification(data);
          } else if (data.ticket.status === "called" && !notificationShown) {
            triggerNotification(data, true);
          }
        }
      } catch (err: any) {
        if (active) {
          setError(err.message || "Erreur lors de la récupération du ticket");
          setLoading(false);
        }
      }
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, 4000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [ticketId, notificationShown]);

  const triggerNotification = (data: TicketDetailsResponse, isNow = false) => {
    setNotificationShown(true);
    let message = "";
    if (lang === "ar") {
      message = isNow
        ? `🚨 تنبيه راني جاي: حان دورك الآن! رقمك هو ${data.ticket.number} في ${data.establishmentName} (شباك ${data.ticket.guichet || "الرئيسي"}). يرجى التقدم فوراً.`
        : `📱 تنبيه راني جاي: اقترب دورك في ${data.establishmentName}! يتبقى ${data.position} أشخاص أمامك فقط (الوقت المقدر: ${data.estimatedWaitTime} دقيقة).`;
    } else {
      message = isNow
        ? `🚨 RaniJay SMS: C'est votre tour ! Votre numéro ${data.ticket.number} est appelé au Guichet ${data.ticket.guichet || "principal"} de ${data.establishmentName}. Veuillez vous présenter immédiatement.`
        : `📱 RaniJay PUSH: Votre tour approche à ${data.establishmentName} ! Plus que ${data.position} personne(s) devant vous (Temps estimé: ${data.estimatedWaitTime} mins).`;
    }
    
    setAlertSMS(message);
    
    // Play a friendly chime sound using audio synthesis if available (web safe)
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime); // D5
      osc.frequency.setValueAtTime(880, audioCtx.currentTime + 0.15); // A5
      gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.4);
    } catch (e) {
      // Audio not allowed or failed
    }
  };

  const handleCancel = async () => {
    try {
      const res = await fetch("/api/queues/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId })
      });
      if (res.ok) {
        onCancelSuccess();
      } else {
        setToastMessage({ type: "error", text: t.cancelNetworkError });
      }
    } catch (err) {
      setToastMessage({ type: "error", text: t.cancelNetworkError });
    } finally {
      setShowCancelConfirm(false);
    }
  };

  const handleSnooze = async () => {
    try {
      const res = await fetch("/api/queues/snooze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId })
      });
      if (res.ok) {
        setToastMessage({ type: "success", text: t.snoozeAlertSuccess });
        // Refetch status immediately
        const resTicket = await fetch(`/api/queues/ticket/${ticketId}`);
        const dataTicket: TicketDetailsResponse = await resTicket.json();
        setDetails(dataTicket);
      } else {
        const data = await res.json();
        setToastMessage({ type: "error", text: data.error || t.snoozeAlertFailed });
      }
    } catch (err) {
      setToastMessage({ type: "error", text: t.snoozeNetworkError });
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center">
        <div className="w-12 h-12 border-4 border-brand-accent border-t-transparent rounded-full animate-spin"></div>
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400 font-medium">{t.syncingText}</p>
      </div>
    );
  }

  if (error || !details) {
    return (
      <div className="p-8 bg-red-50 dark:bg-red-950/20 rounded-2xl text-center max-w-md mx-auto border border-red-100 dark:border-red-900/50">
        <AlertTriangle className="w-10 h-10 text-red-500 mx-auto mb-3" />
        <h4 className="font-semibold text-red-800 dark:text-red-400">{t.ticketErrorTitle}</h4>
        <p className="text-xs text-red-600 dark:text-red-500 mt-1">{t.ticketErrorDesc}</p>
        <button
          onClick={onCancelSuccess}
          className="mt-4 px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-semibold cursor-pointer hover:bg-brand-secondary transition"
        >
          {t.returnHome}
        </button>
      </div>
    );
  }

  const { ticket, establishmentName, serviceName, currentNumber, position, estimatedWaitTime } = details;

  return (
    <div className="w-full max-w-md mx-auto relative px-4 py-4" dir={lang === "ar" ? "rtl" : "ltr"}>
      {/* Custom Toast Alert Overlay */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-24 left-1/2 -translate-x-1/2 z-50 w-[90%] max-w-sm rounded-2xl shadow-2xl p-4 border flex items-center gap-3 transition-all"
            style={{
              backgroundColor: toastMessage.type === "success" ? "#D9FFF4" : "#FEE2E2",
              borderColor: toastMessage.type === "success" ? "#65DCD5" : "#FCA5A5",
              color: toastMessage.type === "success" ? "#321E48" : "#991B1B",
            }}
          >
            <div className="flex-1 text-xs font-extrabold tracking-tight">
              {toastMessage.text}
            </div>
            <button
              onClick={() => setToastMessage(null)}
              className="text-xs opacity-60 hover:opacity-100 font-bold px-1.5 py-0.5 rounded-md hover:bg-black/5"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Custom Confirmation Dialog Overlay */}
      <AnimatePresence>
        {showCancelConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-900/80 backdrop-blur-xs z-50 flex items-center justify-center p-6 rounded-3xl"
          >
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="bg-white dark:bg-slate-900 p-6 rounded-2xl max-w-xs w-full text-center space-y-4 border border-slate-100 dark:border-slate-800 shadow-2xl"
            >
              <div className="w-12 h-12 bg-red-100 dark:bg-red-950/30 text-red-600 rounded-full flex items-center justify-center mx-auto">
                <Trash2 className="w-6 h-6 animate-pulse" />
              </div>
              <div className="space-y-1">
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                  {lang === "ar" ? "إلغاء التذكرة" : "Annuler mon ticket"}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-normal">
                  {t.cancelConfirm}
                </p>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowCancelConfirm(false)}
                  className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl text-xs cursor-pointer transition"
                >
                  {lang === "ar" ? "تراجع" : "Retour"}
                </button>
                <button
                  onClick={handleCancel}
                  className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs cursor-pointer transition shadow-sm shadow-red-500/10"
                >
                  {lang === "ar" ? "إلغاء تذكرتي" : "Confirmer"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Simulation SMS Notification Alert Overlay */}
      <AnimatePresence>
        {alertSMS && (
          <motion.div
            initial={{ opacity: 0, y: -80, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-24 left-1/2 -translate-x-1/2 z-50 w-[90%] max-w-sm bg-slate-900 dark:bg-slate-950 text-white rounded-2xl shadow-2xl p-4 border border-slate-800"
          >
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-brand-accent/20 flex items-center justify-center text-brand-accent shrink-0">
                <Bell className="w-4 h-4 animate-ring" />
              </div>
              <div className="flex-1 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-brand-accent uppercase tracking-widest flex items-center gap-1">
                    <Smartphone className="w-3 h-3" /> {lang === "ar" ? "تنبيه راني جاي" : "Alerte RaniJay"}
                  </span>
                  <span className="text-[10px] text-slate-400">{lang === "ar" ? "الآن" : "À l'instant"}</span>
                </div>
                <p className="text-xs text-slate-200 mt-1 font-medium">{alertSMS}</p>
                <button
                  onClick={() => setAlertSMS(null)}
                  className="mt-2 text-[10px] text-brand-accent font-semibold hover:underline"
                >
                  {lang === "ar" ? "إغلاق محاكاة التنبيه" : "Fermer la simulation de notification"}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TICKET WRAPPER */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-slate-100 dark:border-slate-800/80 overflow-hidden"
      >
        {/* Ticket Header Banner */}
        <div className="p-5 bg-gradient-to-r from-brand-primary to-brand-secondary text-white relative text-center">
          <div className="absolute top-4 right-4 bg-brand-accent/20 text-brand-accent px-2.5 py-1 rounded-full text-[9px] uppercase tracking-wider font-bold flex items-center gap-1 border border-brand-accent/20">
            <ShieldCheck className="w-3 h-3" /> {t.officialBadge}
          </div>
          <h3 className="text-base font-bold tracking-tight">{establishmentName}</h3>
          <p className="text-xs text-brand-light mt-0.5 font-medium">{serviceName}</p>
        </div>

        {/* Ticket Body */}
        <div className="p-6 text-center space-y-6 relative">
          {/* Ticket Number Badge */}
          <div className="space-y-1">
            <span className="text-xs uppercase tracking-wider font-semibold text-slate-400">{t.passageNum}</span>
            <h1 className="text-5xl font-extrabold text-brand-primary dark:text-brand-accent tracking-tight font-mono bg-slate-50 dark:bg-slate-950 py-3 rounded-2xl border border-slate-100 dark:border-slate-800 w-4/5 mx-auto">
              {ticket.number}
            </h1>
          </div>

          {/* Quick Stats Grid */}
          <div className="grid grid-cols-2 gap-4 py-2 border-y border-dashed border-slate-200 dark:border-slate-800">
            <div className="text-center border-r border-slate-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-brand-accent" /> {t.positionLabel}
              </span>
              <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                {ticket.status === "called" ? (
                  <span className="text-brand-accent text-sm font-bold uppercase flex items-center justify-center gap-1">
                    <Bell className="w-4 h-4 animate-bounce" /> {t.calledAlert}
                  </span>
                ) : (
                  lang === "ar" ? `${position}` : `${position}ème`
                )}
              </p>
              <span className="text-[9px] text-slate-500">{t.waitingLabel}</span>
            </div>

            <div className="text-center">
              <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center justify-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-brand-accent" /> {t.waitLabel}
              </span>
              <p className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                {ticket.status === "called" ? (
                  <span className="text-brand-accent text-sm font-semibold uppercase">{lang === "ar" ? "شباك" : "Guichet"} {ticket.guichet}</span>
                ) : (
                  `~${estimatedWaitTime} ${lang === "ar" ? "دقيقة" : "min"}`
                )}
              </p>
              <span className="text-[9px] text-slate-500">{lang === "ar" ? "الوقت التقريبي" : "temps d'attente estimé"}</span>
            </div>
          </div>

          {/* Live Status Indicators */}
          <div className="bg-slate-50 dark:bg-slate-950 rounded-xl p-3 text-xs flex items-center justify-between text-slate-700 dark:text-slate-300">
            <span className="flex items-center gap-1.5 font-medium text-slate-500">
              <span className="w-2.5 h-2.5 rounded-full bg-brand-accent animate-pulse"></span>
              {t.currentServed}
            </span>
            <span className="font-mono font-bold bg-white dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-100 dark:border-slate-700 text-brand-secondary dark:text-brand-accent">
              {ticket.status === "called" ? ticket.number : `${ticket.number.split("-")[0]}-${String(currentNumber).padStart(3, "0")}`}
            </span>
          </div>

          {/* QR Code Container */}
          <div className="flex flex-col items-center justify-center py-2 space-y-2">
            <QRCode value={`https://ranijay.dz/ticket/${ticket.id}`} size={110} />
            <span className="text-[10px] text-slate-400 leading-tight">{t.qrTip}</span>
          </div>

          {/* Alert Offset Settings */}
          <div className="text-left bg-brand-light/20 dark:bg-brand-primary/20 p-3 rounded-xl border border-brand-accent/20">
            <span className="text-[10px] font-bold text-brand-primary dark:text-brand-accent uppercase tracking-wider block mb-1">
              {t.alertPrefTitle}
            </span>
            <p className="text-[10px] text-slate-500">
              {t.alertPrefDesc} <span className="font-bold text-brand-primary dark:text-brand-accent">{ticket.alertOffset} {lang === "ar" ? "مراكز" : "positions"}</span> {lang === "ar" ? "من دورك." : "de votre tour."}
            </p>
          </div>
        </div>

        {/* Action Bottom Section with Circular notches for ticket look */}
        <div className="relative py-4 px-6 bg-slate-50 dark:bg-slate-950/80 border-t border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          {/* Ticket Edge Notches */}
          <div className="absolute -left-3 top-0 -translate-y-1/2 w-6 h-6 bg-slate-100 dark:bg-slate-950 rounded-full border-r border-slate-200 dark:border-slate-800"></div>
          <div className="absolute -right-3 top-0 -translate-y-1/2 w-6 h-6 bg-slate-100 dark:bg-slate-950 rounded-full border-l border-slate-200 dark:border-slate-800"></div>

          <button
            onClick={handleSnooze}
            disabled={ticket.status !== "waiting"}
            className="flex-1 flex items-center justify-center gap-1.5 py-3 bg-white hover:bg-brand-light/10 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold shadow-xs transition hover:-translate-y-0.5 cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-brand-secondary" />
            <span>{t.snoozeBtn}</span>
          </button>

          <button
            onClick={() => setShowCancelConfirm(true)}
            className="flex-1 flex items-center justify-center gap-1.5 py-3 bg-red-50 hover:bg-red-100 dark:bg-red-950/30 dark:hover:bg-red-950/50 text-red-600 dark:text-red-400 rounded-xl border border-red-100 dark:border-red-900/40 text-xs font-semibold transition hover:-translate-y-0.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.cancelBtn}</span>
          </button>
        </div>
      </motion.div>

      {/* Tip for Algerian users */}
      <div className="mt-4 text-center">
        <p className="text-[10px] text-slate-400 flex items-center justify-center gap-1">
          <Hourglass className="w-3.5 h-3.5 text-brand-accent shrink-0" />
          {t.algeriaTip}
        </p>
      </div>
    </div>
  );
};
