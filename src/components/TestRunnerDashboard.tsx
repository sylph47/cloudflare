import React from "react";
import { runAllTests } from "../tests/testRunner";
import { TestSuiteResult, BenchmarkResult } from "../tests/types";
import { Play, CheckCircle2, XCircle, Clock, Zap, ShieldAlert, Activity, RefreshCw } from "lucide-react";

interface TestRunnerDashboardProps {
  onClose?: () => void;
  inline?: boolean;
}

export const TestRunnerDashboard: React.FC<TestRunnerDashboardProps> = ({ onClose, inline = false }) => {
  const [suiteResults, setSuiteResults] = React.useState<TestSuiteResult[]>([]);
  const [isTesting, setIsTesting] = React.useState(false);
  const [benchmarks, setBenchmarks] = React.useState<BenchmarkResult[]>([]);

  const handleRunTests = () => {
    setIsTesting(true);
    // Simulate slight lag for delightful, realistic execution feedback
    setTimeout(async () => {
      try {
        const results = await runAllTests();
        setSuiteResults(results);

        // Retrieve benchmark objects generated during the test suite execution
        const savedBenchmarks = (window as any).__bractracBenchmarks || [];
        setBenchmarks(savedBenchmarks);
      } catch (err) {
        console.error("Test execution failed:", err);
      } finally {
        setIsTesting(false);
      }
    }, 400);
  };

  // Focus trapping, Escape key, and focus restoration
  const modalRef = React.useRef<HTMLDivElement>(null);
  const lastActiveElementRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    lastActiveElementRef.current = document.activeElement as HTMLElement;
    return () => {
      const elem = lastActiveElementRef.current;
      if (elem) {
        setTimeout(() => elem.focus(), 50);
      }
    };
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab") {
        const focusableElements = modalRef.current?.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusableElements || focusableElements.length === 0) return;

        const firstElement = focusableElements[0] as HTMLElement;
        const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement;

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            lastElement.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === lastElement) {
            firstElement.focus();
            e.preventDefault();
          }
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    // Focus close button initially
    const closeBtn = document.getElementById("btn-close-tests");
    if (closeBtn) {
      closeBtn.focus();
    }

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  // Run automatically on first mount
  React.useEffect(() => {
    handleRunTests();
  }, []);

  const totalPassed = suiteResults.reduce((acc, s) => acc + s.passedCount, 0);
  const totalFailed = suiteResults.reduce((acc, s) => acc + s.failedCount, 0);
  const totalTests = totalPassed + totalFailed;
  const totalDuration = suiteResults.reduce((acc, s) => acc + s.totalDurationMs, 0);

  const innerContent = (
    <div 
      ref={inline ? undefined : modalRef}
      role={inline ? undefined : "dialog"}
      aria-modal={inline ? undefined : "true"}
      aria-labelledby="test-runner-dashboard-title"
      className={`bg-slate-900 border border-slate-800 rounded-3xl w-full ${inline ? '' : 'max-w-5xl shadow-2xl h-[85vh]'} overflow-hidden flex flex-col`} 
      id="test-runner-dashboard-modal"
    >
      
      {/* Header */}
      <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h2 id="test-runner-dashboard-title" className="text-sm font-extrabold text-white">System Diagnostics & Automated Test Suite</h2>
            <p className="text-[10px] text-slate-400 mt-0.5">Phase 8 Test Coverage & Performance Benchmarks</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRunTests}
            disabled={isTesting}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-75 rounded-xl transition cursor-pointer"
            id="btn-trigger-tests"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isTesting ? 'animate-spin' : ''}`} />
            {isTesting ? "Executing..." : "Run All Tests"}
          </button>
          {!inline && onClose && (
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition cursor-pointer border border-slate-800"
              id="btn-close-tests"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Content Area */}
      <div className={`overflow-y-auto p-6 space-y-6 bg-slate-900/50 ${inline ? 'max-h-[600px]' : 'flex-1'}`}>
        
        {/* Quick Metrics Cards */}
        {suiteResults.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-slate-950/40 border border-slate-800 flex flex-col justify-between">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Suites Checked</span>
              <span className="text-2xl font-black text-indigo-400 mt-1">{suiteResults.length}</span>
            </div>
            <div className="p-4 rounded-2xl bg-slate-950/40 border border-slate-800 flex flex-col justify-between">
              <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400">Test Cases</span>
              <span className="text-2xl font-black text-white mt-1">{totalTests}</span>
            </div>
            <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-900/40 flex flex-col justify-between">
              <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-400">Passed Checks</span>
              <span className="text-2xl font-black text-emerald-400 mt-1">{totalPassed}</span>
            </div>
            <div className="p-4 rounded-2xl bg-rose-950/20 border border-rose-900/40 flex flex-col justify-between">
              <span className="text-[10px] uppercase tracking-wider font-bold text-rose-400">Failed Checks</span>
              <span className="text-2xl font-black text-rose-400 mt-1">{totalFailed}</span>
            </div>
          </div>
        )}

        {/* Suites results & Details */}
        <div className="space-y-4">
          <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400">Test Execution Log</h3>
          
          {isTesting && suiteResults.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <RefreshCw className="h-8 w-8 text-indigo-400 animate-spin" />
              <span className="text-sm font-semibold text-slate-300">Spinning up test suite engine...</span>
            </div>
          ) : (
            <div className="space-y-4" id="suite-results-container">
              {suiteResults.map((suite, sIdx) => {
                const hasSuiteFailed = suite.failedCount > 0;
                return (
                  <div
                    key={sIdx}
                    className={`rounded-2xl border ${hasSuiteFailed ? 'border-rose-900/50 bg-rose-950/5' : 'border-slate-800 bg-slate-950/20'} overflow-hidden`}
                  >
                    {/* Suite Header */}
                    <div className="px-5 py-3 border-b border-slate-800/60 bg-slate-950/40 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        {hasSuiteFailed ? (
                          <XCircle className="h-4 w-4 text-rose-400" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        )}
                        <span className="text-sm font-extrabold text-white">{suite.suiteName}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs font-mono text-slate-400">
                        <span>{suite.passedCount}/{suite.results.length} passed</span>
                        <span className="text-slate-500">|</span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {suite.totalDurationMs.toFixed(1)}ms
                        </span>
                      </div>
                    </div>

                    {/* Suite Cases */}
                    <div className="divide-y divide-slate-800/40 px-5">
                      {suite.results.map((res, rIdx) => (
                        <div key={rIdx} className="py-2.5 flex flex-col space-y-1.5 justify-center">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                              <span className={`h-1.5 w-1.5 rounded-full ${res.passed ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                              <span className="text-xs text-slate-200 font-medium">{res.name}</span>
                            </div>
                            <span className="text-[10px] font-mono text-slate-500">
                              {res.durationMs.toFixed(2)}ms
                            </span>
                          </div>
                          
                          {!res.passed && (
                            <div className="ml-4 p-3 bg-rose-950/20 border border-rose-900/40 rounded-xl text-[11px] font-mono text-rose-300">
                              <div className="flex items-start gap-1.5">
                                <ShieldAlert className="h-3.5 w-3.5 text-rose-400 shrink-0 mt-0.5" />
                                <span className="whitespace-pre-wrap">{res.message}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Performance Benchmarks Section */}
        {benchmarks.length > 0 && (
          <div className="space-y-4 pt-4 border-t border-slate-800">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-indigo-400" />
              <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400">Live Engine Performance Benchmarks</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4" id="benchmarks-container">
              {benchmarks.map((b, idx) => (
                <div key={idx} className="p-4 rounded-2xl bg-indigo-950/5 border border-indigo-900/30 flex flex-col justify-between space-y-4">
                  <div>
                    <h4 className="text-xs font-extrabold text-white">{b.operation}</h4>
                    <p className="text-[10px] text-slate-400 mt-0.5">Iterations: {b.iterations}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 border-t border-slate-800/40 pt-3">
                    <div>
                      <span className="block text-[8px] uppercase tracking-wider text-slate-500">Avg Duration</span>
                      <span className="text-xs font-mono font-bold text-indigo-300">{b.avgDurationMs.toFixed(3)} ms</span>
                    </div>
                    <div>
                      <span className="block text-[8px] uppercase tracking-wider text-slate-500">Throughput</span>
                      <span className="text-xs font-mono font-bold text-indigo-300">{b.opsPerSecond.toLocaleString(undefined, { maximumFractionDigits: 0 })} ops/s</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>

      {/* Footer */}
      <div className="px-6 py-4 bg-slate-950 border-t border-slate-800 flex items-center justify-between text-xs text-slate-500">
        <span>BracTrac Testing Framework v1.0</span>
        <span className="font-mono">ENV: client-runtime-tests</span>
      </div>

    </div>
  );

  if (inline) {
    return innerContent;
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6" id="test-runner-dashboard-backdrop">
      {innerContent}
    </div>
  );
};
