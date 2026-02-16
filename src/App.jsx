import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import DocViewer from './components/DocViewer';
import BatchDashboard from './components/BatchDashboard';
import UploadScreen from './components/UploadScreen';
import UploadModal from './components/UploadModal';
import { mockBatch } from './data';
import { Menu } from 'lucide-react';

function App() {
  const [isUploaded, setIsUploaded] = useState(true);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [batchData, setBatchData] = useState({
    stats: { total: 0, patients: 0, timestamp: new Date().toLocaleDateString() },
    tree: []
  });
  const [patientSummaries, setPatientSummaries] = useState({});
  const [rawDocuments, setRawDocuments] = useState([]);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  // Responsive Check
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) setIsSidebarOpen(false); // Default to closed on mobile
    };
    handleResize(); // Check on mount
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const transformBackendData = (backendData) => {
    const documents = backendData.documents || [];
    const patientsMap = {};

    documents.forEach((doc, index) => {
      console.log(`Doc ${index} type:`, doc.document_type, "Full doc:", doc);
      // Extract patient info or default
      const patientName = doc.patient_info?.name || "Unknown Patient";
      let rawId = doc.patient_info?.patient_id || `unknown-${index}`;

      // Normalize ID and Name
      const normalizedId = rawId.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      const normalizedName = patientName.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

      // Grouping Strategy:
      // 1. If Name is valid (not "Unknown"), use Name as the key.
      // 2. Else, if ID is valid (not "Unknown"/"NA"), use ID.
      // 3. Else, fallback to unique index.

      let effectiveId = `unknown-${index}`;

      if (normalizedName.length > 3 && !normalizedName.includes('unknownpatient')) {
        effectiveId = normalizedName;
      } else if (normalizedId.length > 3 && !normalizedId.includes('unknown') && !normalizedId.includes('na')) {
        effectiveId = normalizedId;
      }

      const patientDetails = doc.patient_info ? `${doc.patient_info.age_gender || ''} | ${rawId}` : "Details not available";

      if (!patientsMap[effectiveId]) {
        patientsMap[effectiveId] = {
          id: rawId, // Keep display ID as is (or maybe pick the longest one encountered?)
          name: patientName,
          details: patientDetails,
          children: {
            reports: { count: 0, docs: [] },
            prescriptions: { count: 0, docs: [] },
            referrals: { count: 0, docs: [] },
            clinical_notes: { count: 0, docs: [] },
            others: { count: 0, docs: [] }
          }
        };
      } else {
        // Update details if the new one is more complete (optional, but good for UX)
        if (rawId.length > patientsMap[effectiveId].id.length) {
          patientsMap[effectiveId].id = rawId;
          patientsMap[effectiveId].details = patientDetails;
        }
      }

      // Use effectiveId for the map lookup
      const targetPatient = patientsMap[effectiveId];

      // Map document to UI structure
      // Determine category based on Backend Classifier
      let category = 'others';
      const docType = (doc.document_type || '').toLowerCase();
      const lowerText = (doc.ocr_text || '').toLowerCase();

      if (docType.includes('report') || docType.includes('lab') || docType.includes('radiology')) {
        category = 'reports';
      } else if (docType.includes('prescription') || docType.includes('rx')) {
        category = 'prescriptions';
      } else if (docType.includes('referral') || docType.includes('consultation') || docType.includes('referral forms')) {
        category = 'referrals';
      } else if (docType.includes('note')) {
        category = 'clinical_notes';
      }
      // Fallback to text search if Uncategorized
      else if (lowerText.includes('report') || lowerText.includes('lab')) category = 'reports';
      else if (lowerText.includes('prescription') || lowerText.includes('rx')) category = 'prescriptions';
      else if (lowerText.includes('referral')) category = 'referrals';
      else if (lowerText.includes('note')) category = 'clinical_notes';

      const uiDoc = {
        id: doc.filename || `doc-${index}`,
        date: doc.report_dates?.collected_datetime || new Date().toISOString().split('T')[0],
        summary: doc.filename, // Title
        fullText: doc.ocr_text || "No text extracted",
        insight: doc.summary || "No summary generated",
        entities: doc.entities && doc.entities.length > 0 ? doc.entities : (doc.test_results ? doc.test_results.map(t => `${t.test_name}: ${t.result} ${t.units}`) : []),
        confidence: "high" // Placeholder
      };

      targetPatient.children[category].docs.push(uiDoc);
      targetPatient.children[category].count++;
    });

    return {
      stats: {
        total: documents.length,
        patients: Object.keys(patientsMap).length,
        timestamp: new Date().toLocaleDateString()
      },
      tree: Object.values(patientsMap)
    };
  };

  const handleUploadComplete = (data) => {
    console.log("Backend response received:", data);
    try {
      // Append new documents to existing ones
      const newDocs = data.documents || [];
      const updatedDocs = [...rawDocuments, ...newDocs];
      setRawDocuments(updatedDocs);

      // Capture the patient summaries from the backend response
      const newSummaries = data.patient_summaries || {};
      setPatientSummaries(prev => ({ ...prev, ...newSummaries }));

      const transformed = transformBackendData({ documents: updatedDocs });

      // We no longer inject a global caseSummary. 
      // Instead, we pass the patientSummaries map to the dashboard.

      console.log("Transformed data:", transformed);
      setBatchData(transformed);
      setIsUploaded(true);
    } catch (error) {
      console.error("Error transforming data:", error);
      alert("Error processing data. Check console for details.");
    }
  };

  const handleAddDocuments = () => {
    setIsUploadModalOpen(true);
    if (isMobile) setIsSidebarOpen(false);
  };

  const handleDocSelect = (doc) => {
    setSelectedDoc(doc);
    if (isMobile) setIsSidebarOpen(false); // Auto-close sidebar on mobile selection
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-gray-50 relative">

      {/* 1. THE HAMBURGER BUTTON (Visible when sidebar is closed OR on mobile) */}
      {(!isSidebarOpen || isMobile) && (
        <button
          onClick={() => setIsSidebarOpen(true)}
          className="fixed top-4 left-4 z-40 p-2 bg-white text-blue-900 rounded-lg shadow-md border border-gray-200 hover:bg-blue-50 transition-all"
        >
          <Menu className="h-6 w-6" />
        </button>
      )}

      {/* 2. THE SIDEBAR */}
      {/* On Mobile: It's an absolute overlay. On Desktop: It's a relative block. */}
      <div
        className={`
          fixed md:relative z-50 h-full transition-all duration-300 ease-in-out bg-white
          ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full md:-ml-80'} 
          ${isMobile ? 'shadow-2xl' : 'border-r border-gray-200'}
        `}
      >
        <Sidebar
          data={batchData.tree}
          onSelectDoc={handleDocSelect}
          onGoHome={() => { setSelectedDoc(null); if (isMobile) setIsSidebarOpen(false); }}
          onAddDocuments={handleAddDocuments}
          onClose={() => setIsSidebarOpen(false)} // Pass close handler
          isMobile={isMobile}
        />
      </div>

      {/* 3. MOBILE OVERLAY BACKDROP (Click to close sidebar) */}
      {isMobile && isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 backdrop-blur-sm"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* 4. MAIN CONTENT AREA */}
      <div className={`flex-1 h-full overflow-hidden transition-all duration-300 w-full`}>
        {selectedDoc ? (
          <DocViewer doc={selectedDoc} onBack={() => setSelectedDoc(null)} />
        ) : (
          <BatchDashboard
            data={batchData}
            patientSummaries={patientSummaries}
            onSelectDoc={handleDocSelect}
          />
        )}
      </div>

      {/* 5. UPLOAD MODAL */}
      <UploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onUploadComplete={handleUploadComplete}
      />
    </div>
  );
}

export default App;