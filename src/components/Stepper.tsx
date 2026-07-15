import React from "react";
import { Check } from "lucide-react";
import { motion } from "motion/react";

interface StepperProps {
  steps: string[];
  mobileSteps?: string[];
  currentStep: number;
}

export const Stepper: React.FC<StepperProps> = ({ steps, mobileSteps, currentStep }) => {
  return (
    <div className="w-full max-w-2xl mx-auto py-4 sm:py-6 px-1 sm:px-4">
      {/* Connector lines & step bubbles */}
      <div className="relative flex items-center justify-between">
        {/* Background Line */}
        <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[3px] bg-slate-100 dark:bg-slate-800 -z-10" />

        {/* Progress Fill Line */}
        <div
          className="absolute left-0 top-1/2 -translate-y-1/2 h-[3px] bg-gradient-to-r from-brand-primary to-brand-accent -z-10 transition-all duration-500 ease-in-out"
          style={{ width: `${(currentStep / (steps.length - 1)) * 100}%` }}
        />

        {steps.map((step, idx) => {
          const isActive = idx === currentStep;
          const isCompleted = idx < currentStep;

          return (
            <div key={idx} className="flex flex-col items-center relative z-10">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: idx * 0.1, duration: 0.3 }}
                className={`
                  w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm transition-all duration-500 border-2
                  ${isCompleted 
                    ? "bg-brand-accent border-brand-accent text-brand-primary shadow-lg shadow-brand-accent/20" 
                    : isActive 
                    ? "bg-brand-primary border-brand-accent text-brand-accent ring-4 ring-brand-light dark:ring-brand-primary/40 dark:bg-slate-900 shadow" 
                    : "bg-slate-50 border-slate-200 text-slate-400 dark:bg-slate-900 dark:border-slate-800"
                  }
                `}
              >
                {isCompleted ? (
                  <Check className="w-4 h-4 sm:w-5 sm:h-5 stroke-[3px]" />
                ) : (
                  <span>{idx + 1}</span>
                )}
              </motion.div>

              {/* Step name caption (Desktop version) */}
              <span
                className={`
                  absolute -bottom-7 whitespace-nowrap text-xs font-semibold tracking-tight transition-all duration-500 hidden sm:block
                  ${isActive 
                    ? "text-slate-800 dark:text-slate-200 scale-105 font-bold" 
                    : isCompleted 
                    ? "text-brand-secondary dark:text-brand-accent" 
                    : "text-slate-400 dark:text-slate-500"
                  }
                `}
              >
                {step}
              </span>

              {/* Step name caption (Mobile version) */}
              <span
                className={`
                  absolute -bottom-6.5 whitespace-nowrap text-[10px] font-bold tracking-tight transition-all duration-500 block sm:hidden
                  ${isActive 
                    ? "text-brand-accent scale-105" 
                    : isCompleted 
                    ? "text-brand-secondary/80 dark:text-brand-accent/80" 
                    : "text-slate-500"
                  }
                `}
              >
                {mobileSteps && mobileSteps[idx] ? mobileSteps[idx] : step}
              </span>
            </div>
          );
        })}
      </div>
      <div className="h-5 sm:h-6" /> {/* spacer for absolute labels */}
    </div>
  );
};
