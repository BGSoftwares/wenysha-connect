import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import ScrollToTop from "@/components/ScrollToTop";
import { Toaster } from "@/components/ui/toaster";
import ConfirmHost from "@/components/ConfirmHost";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import ErrorBoundary from "./components/ErrorBoundary";
import React, { Suspense, lazy } from "react";
import { PortalRoute } from "./components/auth/PortalRoute";
import { queryClient } from "./lib/queryClient";
import { useInactivityLogout } from "./hooks/useInactivityLogout";
import { IdleWarning } from "./components/auth/IdleWarning";
import { SkipLink } from "./components/layout/SkipLink";

const InactivityLogout = () => {
  const secondsLeft = useInactivityLogout();
  return <IdleWarning seconds={secondsLeft} />;
};

// Lazy loaded components for optimized performance
const Index = lazy(() => import("./pages/Index"));
const Portal = lazy(() => import("./pages/Portal"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const StudentDashboard = lazy(() => import("./pages/StudentDashboard"));
const TeacherDashboard = lazy(() => import("./pages/TeacherDashboard"));
const AccountsDashboard = lazy(() => import("./pages/AccountsDashboard"));
const About = lazy(() => import("./pages/About"));
const Academics = lazy(() => import("./pages/Academics"));
const Departments = lazy(() => import("./pages/Departments"));
const Admissions = lazy(() => import("./pages/Admissions"));
const Gallery = lazy(() => import("./pages/Gallery"));
const Announcements = lazy(() => import("./pages/Announcements"));
const Contact = lazy(() => import("./pages/Contact"));
const Library = lazy(() => import("./pages/Library"));
const ParentPortal = lazy(() => import("./pages/ParentPortal"));
const PrimarySchool = lazy(() => import("./pages/PrimarySchool"));
const Auth = lazy(() => import("./pages/Auth"));
const Terms = lazy(() => import("./pages/Terms"));
const Privacy = lazy(() => import("./pages/Privacy"));
const PaymentReturn = lazy(() => import("./pages/PaymentReturn"));
const SignUp = lazy(() => import("./pages/SignUp"));

// Loading Component
const PageLoader = () => (
  <div className="h-screen w-full flex flex-col items-center justify-center bg-forest relative overflow-hidden">
    <div className="absolute inset-0 bg-noise pointer-events-none opacity-20" />
    <div className="relative z-10 flex flex-col items-center gap-6">
      <div className="h-20 w-20 rounded-2xl bg-gradient-to-br from-accent to-gold-dark p-[2px] animate-float shadow-2xl shadow-accent/20">
        <div className="h-full w-full rounded-[14px] bg-forest flex items-center justify-center border border-white/10">
          <div className="h-10 w-10 border-4 border-accent/20 border-t-accent rounded-full animate-spin" />
        </div>
      </div>
      <div className="flex flex-col items-center gap-2">
        <h2 className="font-heading font-black text-2xl text-white tracking-widest">ABLE GOD GROUP OF SCHOOLS</h2>
        <div className="flex gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-accent animate-bounce" style={{ animationDelay: '0ms' }} />
          <span className="h-1.5 w-1.5 rounded-full bg-accent animate-bounce" style={{ animationDelay: '150ms' }} />
          <span className="h-1.5 w-1.5 rounded-full bg-accent animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      </div>
    </div>
  </div>
);

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <ConfirmHost />
        <BrowserRouter>
          <ScrollToTop />
          <SkipLink />
          <InactivityLogout />
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/signup" element={<SignUp />} />
              <Route path="/payment/return" element={<PaymentReturn />} />
              <Route path="/portal" element={<Portal />} />
              <Route path="/admin/*" element={<PortalRoute role="admin"><AdminDashboard /></PortalRoute>} />
              <Route path="/student/*" element={<PortalRoute role="student"><StudentDashboard /></PortalRoute>} />
              <Route path="/teacher/*" element={<PortalRoute role="teacher"><TeacherDashboard /></PortalRoute>} />
              <Route path="/accounts/*" element={<PortalRoute role="accounts"><AccountsDashboard /></PortalRoute>} />
              <Route path="/parent/*" element={<PortalRoute role="parent"><ParentPortal /></PortalRoute>} />
              <Route path="/about" element={<About />} />
              <Route path="/academics" element={<Academics />} />
              <Route path="/primary" element={<PrimarySchool />} />
              <Route path="/departments" element={<Departments />} />
              <Route path="/admissions" element={<Admissions />} />
              <Route path="/gallery" element={<Gallery />} />
              <Route path="/announcements" element={<Announcements />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/library" element={<Library />} />
              <Route path="*" element={<Index />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
