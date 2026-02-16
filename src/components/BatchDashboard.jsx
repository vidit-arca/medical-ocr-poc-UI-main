import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Users, FileText, AlertTriangle, CheckCircle, Activity, Sparkles, Tag, X, ChevronDown, ChevronUp } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

const BatchDashboard = ({ data, patientSummaries, onSelectDoc }) => {
  const { stats, tree } = data;

  // State for Tooltip (Desktop) and Bottom Sheet (Mobile)
  const [activeTooltip, setActiveTooltip] = useState(null); // { type: 'critical', rect: DOMRect, docs: [] }
  const [isMobile, setIsMobile] = useState(false);
  const [expandedPatients, setExpandedPatients] = useState(new Set());
  const closeTimeoutRef = useRef(null);

  // Responsive Check
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // 1. ADVANCED STATS CALCULATION
  const dynamicStats = useMemo(() => {
    let totalDocs = 0;
    let patientCount = 0;

    // Arrays to hold the actual document objects
    const criticalDocs = [];
    const needsReviewDocs = [];

    tree.forEach(node => {
      if (node.id !== 'uncategorized') patientCount++;

      Object.values(node.children).forEach(category => {
        const docs = category.docs || [];
        totalDocs += docs.length;

        docs.forEach(doc => {
          // Check for Critical Flags
          if (doc.insight.toLowerCase().includes('critical') ||
            doc.insight.toLowerCase().includes('alert') ||
            doc.insight.toLowerCase().includes('high risk')) {
            criticalDocs.push(doc);
          }
          // Check for Low Confidence
          if (doc.confidence === 'low') {
            needsReviewDocs.push(doc);
          }
        });
      });
    });

    return { totalDocs, patientCount, criticalDocs, needsReviewDocs };
  }, [tree]);

  // 2. INTERACTION HANDLERS
  const handleMouseEnter = (e, type, docs) => {
    if (isMobile || docs.length === 0) return;
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);

    setActiveTooltip({
      type,
      rect: e.currentTarget.getBoundingClientRect(),
      docs
    });
  };

  const handleMouseLeave = () => {
    if (isMobile) return;
    closeTimeoutRef.current = setTimeout(() => {
      setActiveTooltip(null);
    }, 300);
  };

  const handleTooltipEnter = () => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
  };

  const handleCardClick = (e, type, docs) => {
    if (!isMobile || docs.length === 0) return;
    // On Mobile: Toggle the bottom sheet
    setActiveTooltip({ type, docs });
  };

  const togglePatientExpansion = (patientId) => {
    setExpandedPatients(prev => {
      const next = new Set(prev);
      if (next.has(patientId)) {
        next.delete(patientId);
      } else {
        next.add(patientId);
      }
      return next;
    });
  };

  // Helper to group docs by date (Timeline Logic)
  const getGroupedDocs = (docs) => {
    const grouped = docs.reduce((acc, doc) => {
      (acc[doc.date] = acc[doc.date] || []).push(doc);
      return acc;
    }, {});
    // Sort Newest First
    return Object.entries(grouped).sort((a, b) => b[0].localeCompare(a[0]));
  };

  // --- SMART CATEGORIZATION HELPER ---
  const categorizeEntities = (entities) => {
    const categories = {
      demographics: [],
      labs: [],
      findings: [],
      others: []
    };

    entities.forEach(entity => {
      if (!entity) return;
      const lower = entity.toLowerCase();

      // Demographics
      if (lower.match(/^(name|age|gender|id|dob|patient|sex|admission type|accession no):/)) {
        categories.demographics.push(entity);
        return;
      }

      // Labs & Vitals (heuristics: numbers + units or specific keywords)
      if (
        lower.match(/\d+\.?\d*\s*(mg\/dl|gm%|u\/l|meq\/l|\/cmm|mmhg|bpm|%|ng\/ml)/) ||
        lower.includes('(high)') ||
        lower.includes('(low)') ||
        lower.includes('(normal)') ||
        lower.includes('(elevated)') ||
        lower.match(/^(bp|pulse|spo2|temp|rr|hr|weight|height):/)
      ) {
        categories.labs.push(entity);
        return;
      }

      // Findings (long text or specific keywords)
      if (entity.length > 40 || lower.includes('no evidence') || lower.includes('impression:') || lower.includes('diagnosis:') || lower.includes('history of') || lower.includes('status')) {
        categories.findings.push(entity);
        return;
      }

      categories.others.push(entity);
    });

    return categories;
  };

  // --- UI RENDER HELPERS ---
  const renderTooltipContent = () => {
    if (!activeTooltip || !activeTooltip.docs) return null;

    return (
      <div className="space-y-4 border-l-2 border-red-200 pl-4 max-h-64 overflow-y-auto custom-scrollbar">
        {getGroupedDocs(activeTooltip.docs).map(([date, docs]) => (
          <div key={date} className="relative">
            <div className="absolute -left-[21px] top-0 h-2.5 w-2.5 rounded-full bg-red-500 border-2 border-white"></div>
            <div className="text-[10px] font-bold text-gray-500 mb-1 uppercase tracking-wider">{date}</div>
            <div className="grid grid-cols-3 gap-2">
              {docs.map(doc => (
                <button
                  key={doc.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectDoc(doc);
                    setActiveTooltip(null);
                  }}
                  className="group flex flex-col items-center gap-1 hover:scale-105 transition-transform"
                >
                  <div className="h-14 w-12 bg-gray-50 border border-gray-200 group-hover:border-red-500 group-hover:bg-red-50 rounded shadow-sm flex items-center justify-center transition-all p-1">
                    {/* Mini Thumbnail Representation */}
                    <FileText className="h-5 w-5 text-gray-400 group-hover:text-red-500" />
                  </div>
                  <span className="text-[9px] text-gray-600 leading-tight text-center w-full truncate px-1">
                    {doc.summary.split(':')[0]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="flex-1 h-screen overflow-y-auto bg-gray-50 p-4 md:p-8 custom-scrollbar pb-20 relative">

      {/* HEADER */}
      <div className="mb-8 mt-12 md:mt-0">
        <h1 className="text-2xl md:text-3xl font-bold text-gray-900 mb-2">Upload Batch Summary</h1>
        <p className="text-gray-500 text-sm md:text-base">Processed on {stats.timestamp} • Batch ID: #OCR-2026-X92</p>
      </div>

      {/* KPI CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 mb-10">

        {/* 1. Total Docs */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div><p className="text-sm font-medium text-gray-500">Total Documents</p><h3 className="text-3xl font-bold text-gray-900 mt-2">{dynamicStats.totalDocs}</h3></div>
            <div className="p-3 bg-blue-50 rounded-lg text-blue-600"><FileText className="h-6 w-6" /></div>
          </div>
        </div>

        {/* 2. Patients */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex justify-between items-start">
            <div><p className="text-sm font-medium text-gray-500">Unique Patients</p><h3 className="text-3xl font-bold text-gray-900 mt-2">{dynamicStats.patientCount}</h3></div>
            <div className="p-3 bg-green-50 rounded-lg text-green-600"><Users className="h-6 w-6" /></div>
          </div>
        </div>

        {/* 3. CRITICAL ALERTS (INTERACTIVE) */}
        <div
          className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 relative cursor-pointer hover:border-red-200 transition-colors"
          onMouseEnter={(e) => handleMouseEnter(e, 'critical', dynamicStats.criticalDocs)}
          onMouseLeave={handleMouseLeave}
          onClick={(e) => handleCardClick(e, 'critical', dynamicStats.criticalDocs)}
        >
          <div className="flex justify-between items-start">
            <div>
              <p className="text-sm font-medium text-gray-500 flex items-center gap-2">
                Critical Alerts
                {dynamicStats.criticalDocs.length > 0 && <span className="flex h-2 w-2 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span><span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span></span>}
              </p>
              <h3 className="text-3xl font-bold text-red-600 mt-2">{dynamicStats.criticalDocs.length}</h3>
            </div>
            <div className="p-3 bg-red-50 rounded-lg text-red-600"><Activity className="h-6 w-6" /></div>
          </div>
          {dynamicStats.criticalDocs.length > 0 && <p className="text-xs text-red-400 mt-2 font-medium">Tap to view details</p>}
        </div>

        {/* 4. Needs Review */}
        <div className={`bg-white p-6 rounded-xl shadow-sm border border-gray-100 ${dynamicStats.needsReviewDocs.length > 0 ? 'ring-2 ring-orange-100' : ''}`}>
          <div className="flex justify-between items-start">
            <div><p className="text-sm font-medium text-orange-600">Needs Review</p><h3 className="text-3xl font-bold text-gray-900 mt-2">{dynamicStats.needsReviewDocs.length}</h3></div>
            <div className="p-3 bg-orange-50 rounded-lg text-orange-600"><AlertTriangle className="h-6 w-6" /></div>
          </div>
        </div>
      </div>

      {/* --- TOOLTIP / BOTTOM SHEET --- */}
      {activeTooltip && (
        <>
          {/* Mobile Backdrop */}
          {isMobile && <div className="fixed inset-0 bg-black/20 z-40 backdrop-blur-[1px]" onClick={() => setActiveTooltip(null)} />}

          <div
            className={`
              bg-white shadow-2xl border border-red-200 p-4 z-50 flex flex-col
              ${isMobile
                ? 'fixed bottom-0 left-0 w-full rounded-t-2xl max-h-[50vh] animate-slide-up'
                : 'fixed rounded-lg w-80'
              }
            `}
            style={!isMobile ? { top: activeTooltip.rect.bottom + 10, left: activeTooltip.rect.left } : {}}
            onMouseEnter={handleTooltipEnter}
            onMouseLeave={handleMouseLeave}
          >
            {isMobile && <div className="flex justify-center mb-2" onClick={() => setActiveTooltip(null)}><div className="w-12 h-1.5 bg-gray-300 rounded-full"></div></div>}

            <h4 className="text-xs font-bold text-gray-400 uppercase mb-3 flex justify-between shrink-0">
              <span>Critical Documents</span>
              <span className="text-[10px] bg-red-100 text-red-700 px-2 py-1 rounded-full border border-red-200 font-bold">ATTENTION REQUIRED</span>
            </h4>

            {renderTooltipContent()}
          </div>
        </>
      )}

      {/* --- REST OF THE DASHBOARD (Table + AI Synthesis) --- */}
      <h2 className="text-xl font-bold text-gray-800 mb-4">Patient Manifest</h2>
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden mb-12 overflow-x-auto">
        <table className="w-full text-left min-w-[600px]">
          <thead className="bg-gray-50 text-gray-500 text-sm border-b">
            <tr><th className="p-4 font-medium">Patient Name</th><th className="p-4 font-medium">Demographics</th><th className="p-4 font-medium">Doc Count</th><th className="p-4 font-medium">Status</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {tree.map(node => {
              const patientDocCount = Object.values(node.children).reduce((acc, curr) => acc + (curr.docs?.length || 0), 0);
              return (
                <tr key={node.id} className="hover:bg-gray-50 transition-colors">
                  <td className="p-4 font-medium text-gray-900">{node.name}</td>
                  <td className="p-4 text-gray-500">{node.details}</td>
                  <td className="p-4"><span className="bg-gray-100 text-gray-700 px-2 py-1 rounded text-xs font-bold">{patientDocCount} Docs</span></td>
                  <td className="p-4">
                    {node.id === 'uncategorized' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-red-50 text-red-700 text-xs font-medium"><AlertTriangle className="h-3 w-3" /> Action Required</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-green-50 text-green-700 text-xs font-medium"><CheckCircle className="h-3 w-3" /> Processed</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* AI Synthesis Logic (Inlined for simplicity) */}
      <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2"><Sparkles className="h-5 w-5 text-purple-600" /> AI Clinical Synthesis</h2>
      <div className="grid grid-cols-1 gap-6">
        {tree.filter(node => node.id !== 'uncategorized').map(node => {
          // Generate Summary inline
          const allInsights = [];
          const allEntities = new Set();
          Object.values(node.children).forEach(category => {
            category.docs.forEach(doc => {
              allInsights.push(doc.insight);
              if (doc.entities) doc.entities.forEach(e => allEntities.add(e));
            });
          });

          const isExpanded = expandedPatients.has(node.id);

          return (
            <div key={node.id} className="bg-gradient-to-br from-white to-purple-50 rounded-xl shadow-sm border border-purple-100 p-6">
              <div className="flex justify-between items-start mb-4">
                <div><h3 className="text-lg font-bold text-gray-900">{node.name}</h3><p className="text-sm text-gray-500">{node.details}</p></div>
                <span className="bg-purple-100 text-purple-700 text-xs font-bold px-3 py-1 rounded-full border border-purple-200">AI Generated</span>
              </div>
              <div className="mb-6">
                <button
                  onClick={() => togglePatientExpansion(node.id)}
                  className="w-full flex items-center justify-between text-xs font-bold text-gray-400 uppercase mb-2 hover:text-purple-600 transition-colors"
                >
                  <span>Longitudinal Summary</span>
                  {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>

                {isExpanded && (
                  <div className="text-gray-700 leading-relaxed text-sm bg-white p-4 rounded-lg border border-purple-100 shadow-sm prose prose-sm max-w-none animate-in fade-in slide-in-from-top-2 duration-300">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        h1: ({ node, ...props }) => <h1 className="text-xl font-bold text-black mt-4 mb-2" {...props} />,
                        h2: ({ node, ...props }) => <h2 className="text-lg font-bold text-black mt-3 mb-2" {...props} />,
                        h3: ({ node, ...props }) => <h3 className="text-md font-bold text-black mt-2 mb-1" {...props} />,
                        strong: ({ node, ...props }) => <strong className="font-bold text-black" {...props} />,
                        ul: ({ node, ...props }) => <ul className="list-disc pl-5 space-y-1 my-2" {...props} />,
                        ol: ({ node, ...props }) => <ol className="list-decimal pl-5 space-y-1 my-2" {...props} />,
                        li: ({ node, ...props }) => <li className="text-gray-800" {...props} />,
                        p: ({ node, ...props }) => <p className="mb-2 text-gray-700" {...props} />,
                      }}
                    >
                      {patientSummaries[node.id] || allInsights.join("\n\n")}
                    </ReactMarkdown>
                  </div>
                )}
              </div>

              {/* Structured Medical Profile */}
              <div>
                {(() => {
                  const cats = categorizeEntities(Array.from(allEntities));
                  return (
                    <div className="mt-6">
                      <h4 className="text-xs font-bold text-gray-400 uppercase mb-3 flex items-center gap-1">
                        <Tag className="h-3 w-3" /> Medical Profile
                      </h4>

                      {/* Demographics Header */}
                      {cats.demographics.length > 0 && (
                        <div className="flex flex-wrap gap-3 mb-4 p-3 bg-blue-50 rounded-lg border border-blue-100">
                          {cats.demographics.map((item, i) => (
                            <span key={i} className="text-sm font-semibold text-blue-900 bg-white px-2 py-1 rounded border border-blue-100 shadow-sm">{item}</span>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Key Findings */}
                        {cats.findings.length > 0 && (
                          <div className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                            <h5 className="text-xs font-bold text-gray-500 uppercase mb-2 flex items-center gap-1"><Activity className="h-3 w-3" /> Key Clinical Findings</h5>
                            <ul className="space-y-2">
                              {cats.findings.map((item, i) => (
                                <li key={i} className="text-xs text-gray-700 flex items-start gap-2 leading-relaxed">
                                  <span className="mt-1.5 w-1 h-1 rounded-full bg-gray-400 shrink-0"></span>
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Labs & Vitals */}
                        {cats.labs.length > 0 && (
                          <div className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                            <h5 className="text-xs font-bold text-gray-500 uppercase mb-2 flex items-center gap-1"><Activity className="h-3 w-3" /> Labs & Vitals</h5>
                            <div className="flex flex-wrap gap-2">
                              {cats.labs.map((item, i) => {
                                const isAbnormal = item.toLowerCase().includes('high') || item.toLowerCase().includes('low') || item.toLowerCase().includes('elevated');
                                return (
                                  <span key={i} className={`px-2 py-1 border rounded text-xs font-medium shadow-sm ${isAbnormal ? 'bg-red-50 border-red-100 text-red-700' : 'bg-white border-gray-200 text-gray-600'}`}>
                                    {item}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Others */}
                      {cats.others.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {cats.others.map((item, i) => (
                            <span key={i} className="px-2 py-1 bg-gray-50 text-gray-400 border border-gray-100 rounded text-[10px]">{item}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          );
        })}
      </div>

    </div >
  );
};

export default BatchDashboard;