import React, { useState, useEffect } from 'react';
import { Upload, FileText, X, CheckCircle, ArrowRight, Loader2 } from 'lucide-react';
import { API_ENDPOINTS } from '../config/api';

const UploadModal = ({ isOpen, onClose, onUploadComplete }) => {
    const [isDragging, setIsDragging] = useState(false);
    const [files, setFiles] = useState([]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [progressSteps, setProgressSteps] = useState([]);
    const [currentProgress, setCurrentProgress] = useState(0);

    if (!isOpen) return null;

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
        setProgressSteps([]);
        setCurrentProgress(0);

        const formData = new FormData();
        files.forEach((file) => {
            formData.append('files', file);
        });

        try {
            // Use SSE endpoint for real-time updates
            const response = await fetch(API_ENDPOINTS.PROCESS_BATCH_STREAM, {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) {
                throw new Error(`Upload failed: ${response.statusText}`);
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n\n');
                buffer = lines.pop() || '';

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const eventData = JSON.parse(line.slice(6));

                        // Add step to progress
                        setProgressSteps((prev) => [...prev, eventData]);

                        // Update progress percentage
                        if (eventData.progress) {
                            setCurrentProgress(eventData.progress);
                        }

                        // Handle batch_complete event
                        if (eventData.type === 'batch_complete') {
                            onUploadComplete(eventData.data);
                            setTimeout(() => {
                                setFiles([]);
                                setIsProcessing(false);
                                setProgressSteps([]);
                                setCurrentProgress(0);
                                onClose();
                            }, 2000); // Show success for 2s before closing
                        }

                        // Handle error event
                        if (eventData.type === 'error') {
                            alert(`Error: ${eventData.message}`);
                            setIsProcessing(false);
                            setProgressSteps([]);
                            setCurrentProgress(0);
                        }
                    }
                }
            }

        } catch (error) {
            console.error('Error uploading files:', error);
            alert(`Error: ${error.message}. \n\nPlease check the console for details.`);
            setIsProcessing(false);
            setProgressSteps([]);
            setCurrentProgress(0);
        }
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <div
                className={`
                    bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col relative transition-all duration-500 ease-in-out
                    ${isProcessing ? 'w-full max-w-5xl h-[600px]' : 'w-full max-w-2xl max-h-[90vh]'}
                `}
            >

                {/* Header */}
                <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50 shrink-0">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900">
                            {isProcessing ? "Processing Batch" : "Add Documents"}
                        </h2>
                        <p className="text-sm text-gray-500">
                            {isProcessing ? `Analyzing documents in real-time... (${currentProgress}%)` : "Upload more files to this batch"}
                        </p>
                    </div>
                    <button
                        onClick={() => {
                            if (isProcessing) {
                                const confirmClose = window.confirm("Processing is in progress. Are you sure you want to close?");
                                if (confirmClose) {
                                    setIsProcessing(false);
                                    setProgressSteps([]);
                                    setCurrentProgress(0);
                                    onClose();
                                }
                            } else {
                                onClose();
                            }
                        }}
                        className="p-2 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-600 transition-colors"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Main Content Area - Split View */}
                <div className={`flex flex-1 overflow-hidden ${isProcessing ? 'flex-row' : 'flex-col'}`}>

                    {/* LEFT PANEL: Upload / File List */}
                    <div className={`
                        flex-1 p-6 overflow-y-auto custom-scrollbar transition-all duration-500
                        ${isProcessing ? 'border-r border-gray-100 bg-gray-50/30' : ''}
                    `}>
                        {/* Drop Zone */}
                        {!isProcessing && (
                            <div
                                className={`
                                    relative border-2 border-dashed rounded-xl p-8 text-center transition-all duration-200 cursor-pointer mb-6
                                    ${isDragging
                                        ? 'border-blue-500 bg-blue-50 scale-[1.02]'
                                        : 'border-gray-200 hover:border-blue-400 hover:bg-gray-50'
                                    }
                                `}
                                onDragOver={handleDragOver}
                                onDragLeave={handleDragLeave}
                                onDrop={handleDrop}
                                onClick={() => document.getElementById('modalFileInput').click()}
                            >
                                <input
                                    type="file"
                                    id="modalFileInput"
                                    multiple
                                    className="hidden"
                                    onChange={handleFileInput}
                                    accept=".pdf,.jpg,.jpeg,.png"
                                />

                                <div className="flex flex-col items-center gap-3">
                                    <div className="p-3 bg-white rounded-full shadow-sm border border-gray-100">
                                        <Upload className="h-6 w-6 text-blue-500" />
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
                        )}

                        {/* File List */}
                        {files.length > 0 ? (
                            <div className="space-y-3">
                                <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center justify-between">
                                    <span>Files in Batch ({files.length})</span>
                                    {!isProcessing && (
                                        <button
                                            onClick={() => setFiles([])}
                                            className="text-xs text-red-500 hover:text-red-600"
                                        >
                                            Clear all
                                        </button>
                                    )}
                                </h3>
                                <div className="space-y-2">
                                    {files.map((file, index) => (
                                        <div key={index} className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-100 shadow-sm">
                                            <div className="flex items-center gap-3 overflow-hidden">
                                                <div className={`
                                                    w-8 h-8 rounded flex items-center justify-center border shrink-0
                                                    ${isProcessing ? 'bg-blue-50 border-blue-100' : 'bg-gray-50 border-gray-200'}
                                                `}>
                                                    <FileText className={`h-4 w-4 ${isProcessing ? 'text-blue-500' : 'text-gray-400'}`} />
                                                </div>
                                                <span className="text-sm text-gray-700 truncate font-medium">{file.name}</span>
                                            </div>
                                            {!isProcessing && (
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); removeFile(index); }}
                                                    className="p-1 hover:bg-red-50 rounded text-gray-400 hover:text-red-500 transition-colors"
                                                >
                                                    <X className="h-4 w-4" />
                                                </button>
                                            )}
                                            {isProcessing && (
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs text-blue-600 font-medium">Processing</span>
                                                    <Loader2 className="h-3 w-3 text-blue-600 animate-spin" />
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            isProcessing && (
                                <div className="flex flex-col items-center justify-center h-full text-gray-400">
                                    <p>No files selected</p>
                                </div>
                            )
                        )}
                    </div>

                    {/* RIGHT PANEL: Real-Time Chain of Thought */}
                    {isProcessing && (
                        <div className="flex-1 p-8 bg-white overflow-y-auto custom-scrollbar">
                            <div className="max-w-md mx-auto space-y-8">
                                <div className="text-center mb-8">
                                    <div className="inline-flex items-center justify-center p-3 bg-blue-50 rounded-full mb-4">
                                        <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
                                    </div>
                                    <h3 className="text-lg font-bold text-gray-900">AI Analysis in Progress</h3>
                                    <p className="text-sm text-gray-500 mt-1">Real-time updates from backend</p>
                                </div>

                                <div className="space-y-4">
                                    {progressSteps.map((step, index) => {
                                        const isLatest = index === progressSteps.length - 1;
                                        const isComplete = step.type === 'file_complete' || step.step?.includes('complete');

                                        return (
                                            <div
                                                key={index}
                                                className={`flex items-start gap-3 transition-all duration-300 ${isLatest ? 'scale-105' : 'opacity-70'}`}
                                            >
                                                <div className={`
                                                    w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-all duration-300
                                                    ${isComplete ? 'bg-green-500 text-white' : 'bg-blue-500 text-white'}
                                                `}>
                                                    {isComplete ? (
                                                        <CheckCircle className="h-4 w-4" />
                                                    ) : (
                                                        <Loader2 className="h-3 w-3 animate-spin" />
                                                    )}
                                                </div>
                                                <div className="flex-1">
                                                    <p className={`text-sm font-medium ${isLatest ? 'text-gray-900' : 'text-gray-600'}`}>
                                                        {step.message}
                                                    </p>
                                                    {step.file_name && (
                                                        <p className="text-xs text-gray-400 mt-0.5">{step.file_name}</p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                {!isProcessing && (
                    <div className="p-6 border-t border-gray-100 bg-gray-50/50 shrink-0">
                        <button
                            onClick={handleProcess}
                            disabled={files.length === 0}
                            className={`
                                w-full py-3 px-6 rounded-xl flex items-center justify-center gap-2 text-white font-medium transition-all duration-200
                                ${files.length === 0
                                    ? 'bg-gray-300 cursor-not-allowed'
                                    : 'bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-200 hover:shadow-blue-300 active:scale-[0.98]'
                                }
                            `}
                        >
                            Add to Batch <ArrowRight className="h-5 w-5" />
                        </button>
                    </div>
                )}

            </div>
        </div>
    );
};

export default UploadModal;
