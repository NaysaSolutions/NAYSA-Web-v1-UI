import React, { useMemo, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../Authentication/AuthContext.jsx";
import { fetchData } from "../Configuration/BaseURL.jsx";

export default function Dashboard1({ user: propUser }) {
  const { user: ctxUser } = useAuth();

  // Use already-available user first
  const immediateUser = useMemo(() => propUser ?? ctxUser ?? null, [propUser, ctxUser]);

  // Only fetch if immediate user is missing OR if you really need to hydrate extra fields
  const { data: userProfile } = useQuery({
    queryKey: ["userProfile", immediateUser?.USER_CODE],
    queryFn: () => fetchData("getUser", { USER_CODE: immediateUser?.USER_CODE }),
    enabled: !!immediateUser?.USER_CODE && !propUser, 
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 1,
  });

  // Prefer immediate user so page renders instantly
  const user = useMemo(
    () => immediateUser ?? userProfile ?? null,
    [immediateUser, userProfile]
  );

  const name = user?.USER_NAME || user?.USER_CODE || "User";

  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    const hasSeenOnboarding = localStorage.getItem("hasSeenOnboarding");
    if (!hasSeenOnboarding) {
      const timer = setTimeout(() => setShowOnboarding(true), 800);
      return () => clearTimeout(timer);
    }
  }, []);

  const dismissOnboarding = () => {
    setShowOnboarding(false);
    localStorage.setItem("hasSeenOnboarding", "true");
  };

  const containerVariants = {
    hidden: { opacity: 0, scale: 0.98 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: {
        duration: 0.5,
        ease: [0.16, 1, 0.3, 1],
        when: "beforeChildren",
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 15 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { type: "spring", stiffness: 300, damping: 24 },
    },
  };

  return (
    <section className="relative min-h-[70vh] flex flex-col items-center justify-center px-6 py-20">
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="w-full max-w-2xl"
      >
        <div
          style={{
            fontFamily:
              "'Aptos', 'Aptos Display', 'Plus Jakarta Sans', 'Segoe UI', system-ui, sans-serif",
            borderColor: "var(--naysa-border, rgba(226, 232, 240, 0.9))",
          }}
          className="relative bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl p-10 sm:p-14 rounded-[28px] border shadow-[0_14px_40px_rgb(15,23,42,0.08)] overflow-hidden"
        >
          {/* Theme Accent Top Bar */}
          <div
            className="absolute inset-x-0 top-0 h-1.5"
            style={{
              backgroundImage:
                "linear-gradient(to right, var(--naysa-accent, #2563eb), var(--naysa-header-from, #93c5fd), var(--naysa-accent, #2563eb))",
            }}
          />

          {/* Subtle theme-matched ambient glow orbs */}
          <motion.div
            animate={{
              scale: [1, 1.1, 1],
              opacity: [0.16, 0.24, 0.16],
            }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
            style={{ backgroundColor: "var(--naysa-accent, #3b82f6)" }}
            className="pointer-events-none absolute top-0 right-0 w-72 h-72 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"
          />
          <motion.div
            animate={{
              scale: [1, 1.08, 1],
              opacity: [0.1, 0.16, 0.1],
            }}
            transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
            style={{ backgroundColor: "var(--naysa-accent, #3b82f6)" }}
            className="pointer-events-none absolute bottom-0 left-0 w-56 h-56 rounded-full blur-3xl translate-y-1/2 -translate-x-1/3"
          />

          <motion.div variants={itemVariants} className="relative z-10 mb-5">
            <p className="text-[26px] sm:text-[28px] font-bold tracking-[0.06em] text-blue-600 dark:text-blue-400 uppercase mb-3 leading-tight">
              NAYSA Financials Cloud
            </p>
            <h1 className="text-[20px] sm:text-[21px] font-light text-slate-900 dark:text-white tracking-tight">
              Hello,{" "}
              <span className="font-semibold text-slate-900 dark:text-white">
                {name}
              </span>
            </h1>
          </motion.div>

          <motion.div
            data-theme-swatch="true"
            variants={itemVariants}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="relative z-10 inline-flex items-center mb-6 cursor-pointer rounded-2xl bg-white px-4 py-2.5 shadow-sm ring-1 ring-slate-200/80"
          >
            <img
              src="/NAYSA.jpg"
              alt="NAYSA Financials"
              className="w-[225px] select-none rounded-md"
              draggable="false"
            />
          </motion.div>

          <motion.span variants={itemVariants} className="relative z-10 text-[15px] text-slate-500 dark:text-slate-400 block mb-9">
            We make life easier through business applications.
          </motion.span>
          
          {/* Footer area with App Version and User ID */}
          <motion.div variants={itemVariants} className="relative z-10 flex flex-wrap items-center gap-4">
            <span
              style={{
                backgroundColor: "var(--naysa-accent-soft, #eff6ff)",
                borderColor: "var(--naysa-border, #dbeafe)",
              }}
              className="text-[10px] font-semibold uppercase tracking-widest px-3 py-1.5 rounded-lg border text-blue-700 dark:text-blue-300"
            >
              APPLICATION DATE: {typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'N/A'}
            </span>
            <div
              style={{ backgroundColor: "var(--naysa-border, #e2e8f0)" }}
              className="h-px flex-1 min-w-[2rem]"
            />
            <span
              style={{
                backgroundColor: "var(--naysa-accent-soft, #eff6ff)",
                borderColor: "var(--naysa-border, #dbeafe)",
              }}
              className="text-[10px] font-semibold uppercase tracking-widest px-3 py-1.5 rounded-lg border text-blue-700 dark:text-blue-300"
            >
              ID: {user?.USER_CODE || "—"}
            </span>
          </motion.div>
          
        </div>
      </motion.div>
    </section>
  );
}