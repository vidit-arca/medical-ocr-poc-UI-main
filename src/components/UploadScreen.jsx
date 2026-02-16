import React, { useState } from 'react';
import { Upload, FileText, X, CheckCircle, ArrowRight, Loader2 } from 'lucide-react';
import { API_ENDPOINTS } from '../config/api';

const UploadScreen = ({ onUploadComplete }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [files, setFiles] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    setFiles((prev) => [...prev, ...droppedFiles]);
  };

  const handleFileInput = (e) => {
    const selectedFiles = Array.from(e.target.files);
    setFiles((prev) => [...prev, ...selectedFiles]);
  };

  const removeFile = (index) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleProcess = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);

    const formData = new FormData();
    files.forEach((file) => {
      formData.append('files', file);
    });

    try {
      const response = await fetch(API_ENDPOINTS.PROCESS_BATCH, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.statusText}`);
      }

      const data = await response.json();
      onUploadComplete(data);
    } catch (error) {
      console.error('Error uploading files:', error);
      alert(`Error: ${error.message}. \n\nPlease check the console for details.`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-4">
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-xl p-8 md:p-12 transition-all duration-300">

        <div className="text-center mb-10">
          <div className="bg-blue-50 w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Upload className="h-8 w-8 text-blue-600" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Upload Medical Records</h1>
          <p className="text-gray-500">
            Drag and drop your patient documents here to start the OCR analysis.
          </p>
        </div>

        {/* Drop Zone */}
        <div
          className={`
            relative border-2 border-dashed rounded-xl p-10 text-center transition-all duration-200 cursor-pointer
            ${isDragging
              ? 'border-blue-500 bg-blue-50 scale-[1.02]'
              : 'border-gray-200 hover:border-blue-400 hover:bg-gray-50'
            }
          `}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => document.getElementById('fileInput').click()}
        >
          <input
            type="file"
            id="fileInput"
            multiple
            className="hidden"
            onChange={handleFileInput}
            accept=".pdf,.jpg,.jpeg,.png"
          />

          <div className="flex flex-col items-center gap-3">
            <div className="p-3 bg-white rounded-full shadow-sm border border-gray-100">
              <FileText className="h-6 w-6 text-blue-500" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700">
                <span className="text-blue-600">Click to upload</span> or drag and drop
              </p>
              <p className="text-xs text-gray-400 mt-1">
                PDF, JPG, PNG (max 10MB)
              </p>
            </div>
          </div>
        </div>

        {/* File List */}
        {files.length > 0 && (
          <div className="mt-8 space-y-3">
            <h3 className="text-sm font-semibold text-gray-700 flex items-center justify-between">
              <span>Selected Files ({files.length})</span>
              <button
                onClick={() => setFiles([])}
                className="text-xs text-red-500 hover:text-red-600"
              >
                Clear all
              </button>
            </h3>
            <div className="max-h-48 overflow-y-auto custom-scrollbar pr-2 space-y-2">
              {files.map((file, index) => (
                <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100 group">
                  <div className="flex items-center gap-3 overflow-hidden">
                    <div className="w-8 h-8 bg-white rounded flex items-center justify-center border border-gray-200 shrink-0">
                      <FileText className="h-4 w-4 text-gray-400" />
                    </div>
                    <span className="text-sm text-gray-600 truncate">{file.name}</span>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); removeFile(index); }}
                    className="p-1 hover:bg-red-50 rounded text-gray-400 hover:text-red-500 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Button */}
        <div className="mt-8">
          <button
            onClick={handleProcess}
            disabled={files.length === 0 || isProcessing}
            className={`
              w-full py-3.5 px-6 rounded-xl flex items-center justify-center gap-2 text-white font-medium transition-all duration-200
              ${files.length === 0
                ? 'bg-gray-300 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-200 hover:shadow-blue-300 active:scale-[0.98]'
              }
            `}
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Processing Batch...
              </>
            ) : (
              <>
                Process Batch <ArrowRight className="h-5 w-5" />
              </>
            )}
          </button>
        </div>

      </div>

      <p className="mt-8 text-xs text-gray-400">
        Powered by Docsy AI • Secure & HIPAA Compliant
      </p>
    </div>
  );
};

export default UploadScreen;
