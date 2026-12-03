import React, { useState, useEffect } from "react";
import { LandingHome, NewProjectPage, Overview, Dataset, Health, Train, Evaluation, Live, History, Versions, Excel, Reports, About } from "./pages";

const PROJECT_TABS = [
  ["overview", "Studio"],
  ["dataset", "Dataset"],
  ["health", "Health"],
  ["train", "Train"],
  ["eval", "Evaluation"],
  ["live", "Live Predict"],
  ["history", "History"],
  ["versions", "Versions"],
  ["reports", "Report"],
];

export default function App() {
  const [pid, setPid] = useState(null);
  const [tab, setTab] = useState(() => (window.location.pathname === "/train" ? "new-project" : "home"));
  const [autoType, setAutoType] = useState(null);
  const [msg, setMsg] = useState(null);

  const toast = (text, err = false) => {
    setMsg({ text, err });
    setTimeout(() => setMsg(null), 4000);
  };

  const navigate = (nextTab, nextPid = null, preselectType = null) => {
    setPid(nextPid);
    setTab(nextTab);
    setAutoType(preselectType);
    const path = nextPid ? `/project/${nextPid}` : nextTab === "new-project" ? "/train" : "/";
    if (window.location.pathname !== path) {
      window.history.pushState({ tab: nextTab, pid: nextPid }, "", path);
    }
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const onPop = (e) => {
      if (e.state) {
        setPid(e.state.pid ?? null);
        setTab(e.state.tab ?? "home");
      } else {
        setPid(null);
        setTab(window.location.pathname === "/train" ? "new-project" : "home");
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const openProject = (id) => navigate("overview", id);
  const goNewProject = (preselectType = null) => navigate("new-project", null, preselectType);
  const goHome = () => navigate("home", null);

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f9fa] text-[#202124]">
      {/* Teachable Machine Clean Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={goHome}
            className="flex items-center gap-2.5 text-left group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-[#1a73e8] text-white flex items-center justify-center font-bold text-lg shadow-sm group-hover:bg-[#1557b0] transition-colors">
              S
            </div>
            <div>
              <div className="font-bold text-lg tracking-tight text-[#1a73e8] leading-none">
                Smart ML Studio
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Teachable Machine &amp; MLOps Suite</div>
            </div>
          </button>

          {/* Project Sub-Navigation Pills when a project is open */}
          {pid ? (
            <nav className="hidden xl:flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              {PROJECT_TABS.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    tab === k
                      ? "bg-white text-[#1a73e8] shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>
          ) : (
            <div className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button type="button" onClick={goHome} className={tab === "home" ? "text-[#1a73e8] font-semibold" : "hover:text-slate-900"}>
                Home
              </button>
              <button type="button" onClick={() => goNewProject()} className={tab === "new-project" ? "text-[#1a73e8] font-semibold" : "hover:text-slate-900"}>
                New Project
              </button>
              <button type="button" onClick={() => navigate("excel")} className={tab === "excel" ? "text-[#1a73e8] font-semibold" : "hover:text-slate-900"}>
                Excel Experiment Analyzer
              </button>
              <button type="button" onClick={() => navigate("about")} className={tab === "about" ? "text-[#1a73e8] font-semibold" : "hover:text-slate-900"}>
                About
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            {pid ? (
              <button type="button" onClick={() => goNewProject()} className="btn2 text-xs">
                ← New / All Projects
              </button>
            ) : tab === "new-project" ? (
              <button type="button" onClick={goHome} className="btn2 text-xs sm:text-sm">
                ← Back to Home
              </button>
            ) : (
              <button type="button" onClick={() => goNewProject()} className="btn text-xs sm:text-sm">
                Get Started
              </button>
            )}
          </div>
        </div>

        {/* Mobile / Tablet Project Tabs */}
        {pid && (
          <div className="xl:hidden border-t border-slate-100 bg-slate-50 px-4 py-2 overflow-x-auto flex gap-1.5">
            {PROJECT_TABS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  tab === k ? "bg-[#1a73e8] text-white" : "bg-white text-slate-600 border border-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {!pid && tab === "home" && (
          <LandingHome
            onGetStarted={goNewProject}
            onOpenExcel={() => navigate("excel")}
            onOpenAbout={() => navigate("about")}
          />
        )}
        {!pid && tab === "new-project" && (
          <NewProjectPage
            open={openProject}
            toast={toast}
            autoType={autoType}
            clearAutoType={() => setAutoType(null)}
          />
        )}
        {!pid && tab === "excel" && <Excel toast={toast} />}
        {!pid && tab === "about" && <About />}

        {pid && tab === "overview" && <Overview pid={pid} go={setTab} toast={toast} back={() => goNewProject()} />}
        {pid && tab === "dataset" && <Dataset pid={pid} toast={toast} />}
        {pid && tab === "health" && <Health pid={pid} />}
        {pid && tab === "train" && <Train pid={pid} toast={toast} />}
        {pid && tab === "eval" && <Evaluation pid={pid} />}
        {pid && tab === "live" && <Live pid={pid} toast={toast} />}
        {pid && tab === "history" && <History pid={pid} />}
        {pid && tab === "versions" && <Versions pid={pid} />}
        {pid && tab === "reports" && <Reports pid={pid} />}
      </main>

      {/* Toast Notification */}
      {msg && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium text-white transition-all ${
            msg.err ? "bg-red-600" : "bg-[#202124]"
          }`}
        >
          {msg.text}
        </div>
      )}
    </div>
  );
}
