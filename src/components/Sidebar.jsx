import React, { useState, useRef } from 'react';
import { User, FileText, Activity, LayoutDashboard, ChevronRight, X } from 'lucide-react';

const Sidebar = ({ data, onSelectDoc, onGoHome, onAddDocuments, onClose, isMobile }) => {
  const [hoverData, setHoverData] = useState({ id: null, style: {}, categoryDocs: [] });
  const closeTimeoutRef = useRef(null);

  const getTimelineData = (docs) => {
    return docs.reduce((acc, doc) => {
      (acc[doc.date] = acc[doc.date] || []).push(doc);
      return acc;
    }, {});
  };

  const getSortedTimelineEntries = () => {
    if (!hoverData.categoryDocs.length) return [];
    const grouped = getTimelineData(hoverData.categoryDocs);
    return Object.entries(grouped).sort((a, b) => b[0].localeCompare(a[0]));
  };

  // --- DESKTOP HOVER LOGIC ---
  const handleRowEnter = (e, patientId, catKey, docs) => {
    if (isMobile) return; // Ignore hover on mobile
    if (docs.length === 0) return;
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);

    const rect = e.currentTarget.getBoundingClientRect();
    const windowHeight = window.innerHeight;
    const middleOfScreen = windowHeight / 2;

    let newStyle = { left: rect.right + 5 };

    if (rect.top > middleOfScreen) {
      newStyle.bottom = windowHeight - rect.bottom;
      newStyle.top = 'auto';
    } else {
      newStyle.top = rect.top;
      newStyle.bottom = 'auto';
    }

    setHoverData({
      id: `${patientId}-${catKey}`,
      style: newStyle,
      categoryDocs: docs
    });
  };

  // --- MOBILE TAP LOGIC ---
  const handleRowClick = (patientId, catKey, docs) => {
    if (!isMobile) return; // Ignore click on desktop (hover handles it)
    if (docs.length === 0) return;

    // On mobile, we ignore 'top/left' style and use fixed CSS classes instead
    setHoverData({
      id: `${patientId}-${catKey}`,
      style: {}, // Style irrelevant for mobile bottom sheet
      categoryDocs: docs
    });
  };

  const handleLeave = () => {
    if (isMobile) return; // On mobile, we close via backdrop click, not mouse leave
    closeTimeoutRef.current = setTimeout(() => {
      setHoverData({ id: null, style: {}, categoryDocs: [] });
    }, 300);
  };

  const handleTooltipEnter = () => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
  };

  // Close handler for Mobile Backdrop
  const closeMobileSheet = (e) => {
    e.stopPropagation();
    setHoverData({ id: null, style: {}, categoryDocs: [] });
  };

  return (
    <div className="w-80 h-full flex flex-col bg-white relative">
      <div className="p-4 border-b border-gray-200 bg-white flex justify-between items-center">
        <h2 className="text-xl font-bold text-blue-900 flex items-center gap-2">
          <Activity className="h-6 w-6" /> Docsy
        </h2>
        {/* Main Sidebar Close Button */}
        <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded text-gray-500 md:hidden">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="p-4 border-b border-gray-200">
        <button
          onClick={onGoHome}
          className="w-full flex items-center gap-2 bg-blue-50 text-blue-700 px-3 py-2 rounded-lg hover:bg-blue-100 transition-colors text-sm font-medium mb-2"
        >
          <LayoutDashboard className="h-4 w-4" />
          Batch Dashboard
        </button>
        <button
          onClick={onAddDocuments}
          className="w-full flex items-center gap-2 bg-white border border-gray-200 text-gray-700 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors text-sm font-medium"
        >
          <FileText className="h-4 w-4" />
          Add Documents
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        {data.map((patient) => (
          <div key={patient.id} className="mb-6 bg-white rounded-lg shadow-sm border border-gray-100">
            <div className="p-3 bg-blue-50 border-b border-blue-100">
              <h3 className="font-bold text-gray-800 flex items-center gap-2">
                <User className="h-4 w-4 text-blue-600" /> {patient.name}
              </h3>
              <p className="text-xs text-gray-500 ml-6">{patient.details}</p>
            </div>

            <div className="p-2 space-y-1">
              {Object.entries(patient.children || {}).map(([key, category]) => (
                <div
                  key={key}
                  className={`flex justify-between items-center p-2 rounded text-sm cursor-pointer transition-colors relative
                    ${category.count > 0 ? 'hover:bg-blue-100 text-gray-700' : 'text-gray-300'}`}
                  // Desktop Hover
                  onMouseEnter={(e) => handleRowEnter(e, patient.id, key, category.docs)}
                  onMouseLeave={handleLeave}
                  // Mobile Tap
                  onClick={() => handleRowClick(patient.id, key, category.docs)}
                >
                  <span className="capitalize">
                    {key === 'referrals' ? 'Referral Forms' : key.replace('_', ' ')}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="bg-gray-100 px-2 py-0.5 rounded-full text-xs font-bold">{category.count}</span>
                    {category.count > 0 && <ChevronRight className="h-3 w-3 text-gray-400" />}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* --- MOBILE BACKDROP (Only visible when Tooltip is open on Mobile) --- */}
      {isMobile && hoverData.id && (
        <div
          className="fixed inset-0 bg-black/20 z-40 backdrop-blur-[1px]"
          onClick={closeMobileSheet}
        />
      )}

      {/* --- THE UNIFIED TOOLTIP / BOTTOM SHEET --- */}
      {hoverData.id && (
        <div
          className={`
            bg-white shadow-2xl border border-blue-200 p-4 z-50 flex flex-col
            ${isMobile
              ? 'fixed bottom-0 left-0 w-full rounded-t-2xl max-h-[50vh] animate-slide-up' // Mobile Bottom Sheet
              : 'fixed rounded-lg w-80' // Desktop Floating Tooltip
            }
          `}
          style={!isMobile ? hoverData.style : {}} // Apply coords only on desktop
          onMouseEnter={handleTooltipEnter}
          onMouseLeave={handleLeave}
        >
          {/* Mobile Drag Handle / Close Header */}
          {isMobile && (
            <div className="flex justify-center mb-2" onClick={closeMobileSheet}>
              <div className="w-12 h-1.5 bg-gray-300 rounded-full"></div>
            </div>
          )}

          <h4 className="text-xs font-bold text-gray-400 uppercase mb-3 flex justify-between shrink-0">
            <span>Timeline</span>
            <span className="flex items-center gap-1 text-[10px] text-green-600 font-bold bg-green-50 px-2 py-1 rounded-full border border-green-100">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
              </span>
              LIVE
            </span>
          </h4>

          <div className="space-y-4 border-l-2 border-blue-200 pl-4 overflow-y-auto custom-scrollbar flex-1">
            {getSortedTimelineEntries().map(([date, docs]) => (
              <div key={date} className="relative">
                <div className="absolute -left-[21px] top-0 h-2.5 w-2.5 rounded-full bg-blue-500 border-2 border-white"></div>
                <div className="text-[10px] font-bold text-gray-500 mb-1 uppercase tracking-wider">{date}</div>

                <div className="grid grid-cols-3 gap-2">
                  {docs.map(doc => (
                    <button
                      key={doc.id}
                      onClick={() => {
                        onSelectDoc(doc);
                        if (isMobile) closeMobileSheet({ stopPropagation: () => { } }); // Close sheet on select
                      }}
                      className="group flex flex-col items-center gap-1 hover:scale-105 transition-transform"
                    >
                      <div className="h-14 w-12 bg-gray-50 border border-gray-200 group-hover:border-blue-500 group-hover:bg-blue-50 rounded shadow-sm flex items-center justify-center transition-all">
                        <FileText className="h-5 w-5 text-gray-400 group-hover:text-blue-500" />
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
        </div>
      )}
    </div>
  );
};

export default Sidebar;