
# SSE Streaming Endpoint for Real-Time Progress
@app.post("/api/claims/process-batch-stream")
async def process_batch_stream(files: List[UploadFile] = File(...)):
    """
    Process multiple documents with real-time progress streaming via Server-Sent Events (SSE).
    """
    import asyncio
    import json
    
    async def event_generator():
        try:
            processed_documents = []
            combined_ocr_text = ""
            total_files = len(files)
            
            for file_index, file in enumerate(files):
                filename = file.filename
                
                # Emit file_start event
                yield f"data: {json.dumps({'type': 'file_start', 'file_index': file_index, 'file_name': filename, 'total_files': total_files, 'message': f'Starting {filename}...'})}\n\n"
                
                file_content = await file.read()
                content_type = file.content_type or _guess_content_type(filename)
                
                # Create progress callback for this file
                async def progress_callback(step_type, message):
                    event_data = {
                        'type': 'step',
                        'file_index': file_index,
                        'file_name': filename,
                        'step': step_type,
                        'message': message,
                        'progress': int(((file_index) / total_files) * 100)
                    }
                    yield f"data: {json.dumps(event_data)}\n\n"
                
                # Process file with progress callback
                result = await _process_single_file(filename, file_content, content_type, progress_callback)
                
                # Extract patient data
                yield f"data: {json.dumps({'type': 'step', 'file_index': file_index, 'file_name': filename, 'step': 'extraction_start', 'message': 'Extracting clinical entities...'})}\n\n"
                
                extracted_data = {}
                if result["ocr_text"] and not result["ocr_text"].startswith("OCR Error"):
                    extracted_data = extract_patient_data_json(result["ocr_text"], result.get("document_type", "Uncategorized"))
                    entity_count = len(extracted_data.get("entities", []))
                    yield f"data: {json.dumps({'type': 'step', 'file_index': file_index, 'file_name': filename, 'step': 'extraction_complete', 'message': f'Extracted {entity_count} clinical findings'})}\n\n"
                
                # Add to processed documents
                processed_documents.append({
                    "filename": filename,
                    **result,
                    "patient_info": {
                        "name": extracted_data.get("patient_name", "Unknown Patient"),
                        "patient_id": extracted_data.get("patient_id", "Unknown"),
                        "age_gender": extracted_data.get("age_gender", "")
                    },
                    "summary": extracted_data.get("summary", ""),
                    "entities": extracted_data.get("entities", [])
                })
                
                combined_ocr_text += f"\n\n--- Document: {filename} ---\n\n"
                combined_ocr_text += result.get("ocr_text", "")
                
                # Emit file_complete event
                yield f"data: {json.dumps({'type': 'file_complete', 'file_index': file_index, 'file_name': filename, 'message': f'Completed {filename}'})}\n\n"
            
            # Generate batch summary
            yield f"data: {json.dumps({'type': 'step', 'step': 'batch_summary', 'message': 'Generating comprehensive batch summary...'})}\n\n"
            
            case_summary = ""
            if combined_ocr_text.strip():
                batch_data = extract_patient_data_json(combined_ocr_text)
                case_summary = batch_data.get("summary", "Batch processing complete.")
            
            # Emit batch_complete event with final data
            final_data = {
                "documents": processed_documents,
                "case_summary": case_summary
            }
            yield f"data: {json.dumps({'type': 'batch_complete', 'message': 'All files processed successfully', 'data': final_data})}\n\n"
            
        except Exception as e:
            import traceback
            error_msg = f"Batch processing error: {str(e)}"
            print(f"{error_msg}\n{traceback.format_exc()}")
            yield f"data: {json.dumps({'type': 'error', 'message': error_msg})}\n\n"
    
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"  # Disable nginx buffering
        }
    )
