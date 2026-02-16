import React, { useState } from 'react';
import { CheckCircle, AlertTriangle, Copy, Check, Tag, ArrowLeft } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';

const DocViewer = ({ doc, onBack }) => {
  const [copied, setCopied] = useState(false);

  // --- FIXED: DYNAMIC COPY LOGIC ---
  const handleCopy = () => {
    if (!doc) return;

    // 1. Construct a structured text block using the LIVE 'doc' prop
    const reportLines = [
      `--- DHANVANTARI AI SUMMARY ---`,
      `Document: ${doc.summary}`,
      `Date:     ${doc.date}`,
      `ID:       ${doc.id}`,
      ``,
      `[CLINICAL INSIGHT]`,
      `${doc.insight}`,
      ``,
      `[KEY ENTITIES DETECTED]`,
      // Map entities to a list, or show 'None' if empty
      doc.entities?.length > 0 ? doc.entities.map(e => `- ${e}`).join('\n') : '- None detected',
      ``,
      `[CONFIDENCE SCORE]`,
      `${doc.confidence ? doc.confidence.toUpperCase() : 'UNKNOWN'}`,
      `------------------------------`
    ];

    // 2. Join into a single string
    const textToCopy = reportLines.join('\n');

    // 3. Write to clipboard
    navigator.clipboard.writeText(textToCopy).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(err => {
      console.error('Failed to copy:', err);
    });
  };

  // Badge Logic (Helper)
  const getConfidenceBadge = (level) => {
    switch (level) {
      case 'low':
        return (
          <span className="flex items-center gap-1 text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded-full border border-red-200">
            <AlertTriangle className="h-3 w-3" /> Low Confidence
          </span>
        );
      case 'medium':
        return (
          <span className="flex items-center gap-1 text-[10px] bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded-full border border-yellow-200">
            <AlertTriangle className="h-3 w-3" /> Medium Confidence
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1 text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full border border-green-200">
            <CheckCircle className="h-3 w-3" /> High Confidence
          </span>
        );
    }
  };

  if (!doc) return null;

  return (
    <div className="flex-1 flex flex-col h-screen overflow-hidden bg-white">

      {/* --- TOP BAR --- */}
      <div className="min-h-16 md:h-16 bg-white border-b flex flex-col md:flex-row items-start md:items-center px-4 md:px-6 py-3 md:py-0 justify-between shadow-sm z-10 gap-3 md:gap-0 mt-12 md:mt-0">

        <div className="flex items-center gap-3 w-full md:w-auto">
          {/* Back Button (Mobile) */}
          <button
            onClick={onBack}
            className="p-2 -ml-2 hover:bg-gray-100 rounded-full text-gray-600 md:hidden"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="overflow-hidden">
            <h2 className="font-bold text-lg md:text-xl text-gray-800 truncate leading-tight">
              {doc.summary}
            </h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs font-mono text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                ID: {doc.id}
              </span>
              <span className="text-xs text-gray-400">|</span>
              <span className="text-xs text-gray-500">
                {doc.date}
              </span>
            </div>
          </div>
        </div>

        {/* Copy Button */}
        <button
          onClick={handleCopy}
          className={`flex items-center justify-center gap-2 text-sm px-4 py-2 rounded transition-all duration-200 border w-full md:w-auto
            ${copied
              ? 'bg-green-50 text-green-700 border-green-200'
              : 'text-blue-600 hover:bg-blue-50 border-transparent hover:border-blue-100'}`}
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? "Copied!" : "Copy Insights"}
        </button>
      </div>

      {/* --- SPLIT PANE --- */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">

        {/* LEFT PANE (Editable OCR) */}
        <div className="w-full md:w-1/2 p-4 bg-gray-100 border-b md:border-b-0 md:border-r border-gray-200 overflow-y-auto custom-scrollbar h-1/2 md:h-full">
          <div className="bg-white shadow-sm h-full min-h-[400px] p-6 rounded border border-gray-200 flex flex-col">
            <div className="flex justify-between items-center mb-4 border-b pb-2 shrink-0">
              <h4 className="text-xs font-bold text-gray-400 uppercase">OCR Extracted Text</h4>
              {getConfidenceBadge(doc.confidence)}
            </div>
            <div className="w-full flex-1 text-sm text-gray-700 leading-relaxed p-1 bg-transparent overflow-y-auto markdown-body">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeRaw]}
              >
                {doc.fullText}
              </ReactMarkdown>
            </div>
          </div>
        </div>

        {/* RIGHT PANE (Insights) */}
        <div className="w-full md:w-1/2 p-6 bg-white overflow-y-auto custom-scrollbar h-1/2 md:h-full">

          <div className="bg-blue-50 border border-blue-100 rounded-xl p-6 mb-6 shadow-sm">
            <h3 className="text-blue-900 font-bold text-lg mb-3 flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-blue-600" /> Clinical Insight
            </h3>
            <div className="text-gray-700 leading-relaxed text-sm prose prose-sm max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                {doc.insight}
              </ReactMarkdown>
            </div>
          </div>

          <div className="space-y-4">
            <div className="border border-gray-200 p-5 rounded-lg">
              <h4 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
                <Tag className="h-4 w-4" /> Key Entities Detected
              </h4>
              <div className="flex flex-wrap gap-2">
                {doc.entities && doc.entities.length > 0 ? (
                  doc.entities.map((entity, index) => (
                    <span key={index} className="px-3 py-1 bg-purple-50 text-purple-700 border border-purple-100 text-xs font-medium rounded-full">
                      {entity}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-gray-400 italic">No specific entities detected.</span>
                )}
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default DocViewer;