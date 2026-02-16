from typing import List
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
import requests
import uvicorn

app = FastAPI()

# Allow CORS for frontend
# Allow CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:3000",
        "http://localhost:8080",
        "*"  # Keep wildcard for ngrok/other access
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

import os
import base64
from dotenv import load_dotenv
from openai import OpenAI, AzureOpenAI
from pathlib import Path

# Load environment variables
def load_and_log_env():
    # 1. Load parent .env (Global settings like Azure)
    env_path_parent = Path(__file__).parent.parent / '.env'
    if env_path_parent.exists():
        load_dotenv(dotenv_path=env_path_parent, override=True)
        print(f"✅ Loaded parent .env from {env_path_parent}")
    else:
        print(f"⚠️ Parent .env NOT FOUND at {env_path_parent}")

    # 2. Load local .env (Local overrides like LandingAI key)
    env_path_local = Path(__file__).parent / '.env'
    if env_path_local.exists():
        load_dotenv(dotenv_path=env_path_local, override=True)
        print(f"✅ Loaded local .env from {env_path_local}")
    else:
        print(f"⚠️ Local .env NOT FOUND at {env_path_local}")

    # Log critical values (masked)
    llm_p = os.getenv('LLM_PROVIDER', 'openai').lower()
    landing_k = os.getenv('LANDING_API_KEY', '')
    print(f"Loaded Configuration:")
    print(f"  - LLM_PROVIDER: {llm_p}")
    print(f"  - LANDING_API_KEY: {'Found (' + landing_k[:4] + '...)' if landing_k else 'Missing'}")
    return llm_p, landing_k

LLM_PROVIDER, RAW_LANDING_KEY = load_and_log_env()

import re

def clean_clinical_insight(text: str) -> str:
    """
    Post-process clinical insight to remove forbidden administrative content.
    This function strips out content that should not appear in clinical insights or longitudinal summaries.
    Patient Details are displayed only once at the top - all duplicates are removed.
    """
    if not text:
        return text
    
    cleaned = text
    
    # =========================================================================
    # PHASE 1: Identify the first "Patient Clinical Summary" or similar header
    # This is the ONLY place patient info should appear
    # =========================================================================
    
    # Find the position of the first valid patient header
    first_valid_header_match = re.search(
        r'(?:\*\*)?Patient\s+Clinical\s+Summary(?:\*\*)?',
        cleaned, 
        flags=re.IGNORECASE
    )
    
    safe_zone_end = 0
    if first_valid_header_match:
        # Allow some content after the header (e.g., Diagnosis)
        # We'll assume the first 500 chars or until the first double newline after some content is safe
        safe_zone_end = first_valid_header_match.start() + 500
    else:
        # If no specific header, just assume the start of the doc is the patient info
        safe_zone_end = 300
        
    # =========================================================================
    # PHASE 2: Remove ALL "Patient Details" / "Patient Information" sections
    # that appear AFTER the safe zone
    # =========================================================================
    
    if len(cleaned) > safe_zone_end:
        before_safe_zone = cleaned[:safe_zone_end]
        after_safe_zone = cleaned[safe_zone_end:]
        
        # Pattern to match Patient Details header and subsequent demographic lines
        # Matches: Header -> Newline -> (Key: Value -> Newline)*
        duplicate_patient_pattern = (
            r'(?:^|\n)\s*'
            r'(?:#+\s*)?'                        # Optional markdown header
            r'(?:\*\*)?'                         # Optional bold
            r'Patient\s+(?:Details|Information)' # Header
            r'(?:\*\*)?'                         # Optional bold end
            r'\s*:?\s*\n'                        # Newline
            r'(?:'                               # Content group
            r'\s*(?:Name|Age|Gender|ID|Registration|Reg|MRN|UHID|Patient)[^:\n]*:[^\n]*\n?' # Key-value lines
            r')+'                                # One or more lines
        )
        
        after_safe_zone = re.sub(duplicate_patient_pattern, '\n', after_safe_zone, flags=re.IGNORECASE | re.MULTILINE)
        
        # Also remove standalone headers if they were left behind
        standalone_header_pattern = r'(?:^|\n)\s*(?:#+\s*)?(?:\*\*)?Patient\s+(?:Details|Information)(?:\*\*)?\s*:?\s*(?=\n)'
        after_safe_zone = re.sub(standalone_header_pattern, '\n', after_safe_zone, flags=re.IGNORECASE | re.MULTILINE)
        
        cleaned = before_safe_zone + after_safe_zone

    # =========================================================================
    # PHASE 3: Remove other forbidden administrative content
    # =========================================================================
    
    forbidden_patterns = [
        # Administrative metadata - signatures and prepared/verified by
        r'(?:Summary\s+)?(?:Prepared|Verified|Authorized|Reported)\s+(?:by|and\s+Verified\s+by)[:\s]*(?:Dr\.?\s*)?[A-Za-z\s\.]*(?:\n|$)',
        r'Report\s+authorized\s+by[:\s]*[^\n]+',
        r'Approved\s+by[:\s]*[^\n]+',
        r'Summary\s+Prepared\s+and\s+Verified\s+by\s*$',
        
        # Attending Physician/Oncologist sections
        # Matches "Attending X" header followed by lines with "Dr." or just names
        # Handle same-line case: "Attending Oncologist: Dr. Name"
        r'(?:^|\n)\s*Attending\s+(?:Physician|Oncologist|Doctor)[^\n]*:?[ \t]*(?:Dr\.|Prof\.)[^\n]*\n?',
        # Handle multi-line case
        r'(?:^|\n)\s*Attending\s+(?:Physician|Oncologist|Doctor)[^\n]*\n(?:[^\n]*(?:Dr\.|Prof\.)[^\n]*\n?)+',
        r'(?:^|\n)\s*Attending\s+(?:Physician|Oncologist|Doctor)[^\n]*\n(?:[A-Za-z\s\.]+\n){1,3}', # Fallback for names without Dr.
        
        # Document headers that should not appear
        r'Laboratory\s+(?:Report|Test\s+Report)\s+Summary\s+(?:for\s+)?[A-Z\s]+\n?',
        
        # Sample IDs and accession numbers
        r'Sample\s+IDs?[:\s]*[^\n]+\n',
        r'Accession\s+(?:Number|No\.?)[:\s]*[^\n]+\n',
        
        # Test/Report Details sections
        r'\n\s*Test\s+Details\s*\n(?:Date\s+of\s+Report[:\s]*[^\n]+\n)?(?:Sample\s+IDs?[:\s]*[^\n]+\n)?',
        r'\n\s*Report\s+Details\s*\n(?:Report\s+Date[:\s]*[^\n]+\n)?',
    ]
    
    for pattern in forbidden_patterns:
        cleaned = re.sub(pattern, '\n', cleaned, flags=re.IGNORECASE | re.MULTILINE)
    
    # Remove empty list items (e.g. "* ", "- ", "• " on their own lines)
    cleaned = re.sub(r'(?:^|\n)\s*[\*\-•]\s*(?=\n|$)', '\n', cleaned)
    
    # Clean up excessive newlines
    cleaned = re.sub(r'\n{3,}', '\n\n', cleaned)
    
    return cleaned.strip()

@app.on_event("startup")
async def startup_event():
    print("--- STARTUP CHECKS ---")
    
    # 1. Check Classifier
    classifier_url = os.getenv("CLASSIFIER_URL", "http://127.0.0.1:3050/document_inference/")
    print(f"Checking Classifier at {classifier_url}...")
    try:
        # Just checking if we can reach the host, even if 405 or 404 it means connection is there
        requests.get(classifier_url, timeout=5)
        print("✅ Classifier: REACHABLE")
    except Exception as e:
        print(f"❌ Classifier: UNREACHABLE ({str(e)})")

    # 2. Check Ollama & Model
    base_ollama_url = os.getenv("OLLAMA_URL", "http://localhost:11434")
    print(f"Checking Ollama at {base_ollama_url}...")
    try:
        # Check version/status
        requests.get(base_ollama_url, timeout=5)
        print("✅ Ollama Service: REACHABLE")
        
        # Check for 'mistral' model
        tags_url = f"{base_ollama_url}/api/tags"
        resp = requests.get(tags_url, timeout=10)
        if resp.status_code == 200:
            models = resp.json().get("models", [])
            model_names = [m.get("name") for m in models]
            print(f"Available models: {model_names}")
            
            if "mistral:latest" not in model_names and "mistral" not in model_names:
                print("⚠️ Model 'mistral' MISSING. Attempting to pull...")
                pull_url = f"{base_ollama_url}/api/pull"
                # Fire and forget pull request (or wait, but pulling takes time)
                # For simplicity, we'll wait a bit or just trigger it.
                # Ideally, we should stream it, but let's just trigger it.
                requests.post(pull_url, json={"model": "mistral"}, timeout=1) 
                print("⏳ Triggered 'mistral' pull. This may take a while.")
            else:
                print("✅ Model 'mistral': FOUND")
        else:
            print(f"❌ Ollama Tags Error: {resp.status_code}")
            
    except Exception as e:
        print(f"❌ Ollama Service: UNREACHABLE ({str(e)})")
        
    print("--- END STARTUP CHECKS ---")



# LandingAI Configuration
ADE_PARSE_URL = "https://api.va.landing.ai/v1/ade/parse"

def configure_landing_headers(api_key):
    if not api_key: 
        print("⚠️ No LandingAI API Key provided.")
        return {}
    
    # Heuristic: if it starts with pat_ or land_sk_, it's a raw key that needs encoding
    if api_key.startswith("land_sk_") or api_key.startswith("pat_"):
        print(f"🔑 Encoding raw LandingAI key (starts with {api_key[:4]}...)")
        auth_str = f"{api_key}:"
        b64_auth_str = base64.b64encode(auth_str.encode()).decode()
        return {"Authorization": f"Basic {b64_auth_str}"}
    else:
        # Assume it's already base64 encoded (username:password format)
        print(f"🔑 Using LandingAI key as-is (starts with {api_key[:4]}...)")
        return {"Authorization": f"Basic {api_key}"}

HEADERS = configure_landing_headers(RAW_LANDING_KEY)


def _guess_content_type(name: str) -> str:
    name_l = name.lower()
    if name_l.endswith(".pdf"): return "application/pdf"
    if name_l.endswith(".png"): return "image/png"
    if name_l.endswith(".jpg") or name_l.endswith(".jpeg"): return "image/jpeg"
    return "application/octet-stream"

import json

def extract_patient_data_json(text: str, document_type: str = "Uncategorized") -> dict:
    """
    Extracts structured patient data using local Ollama (Mistral) in JSON format.
    Selects the prompt based on the provided document_type.
    """
    if not text or len(text) < 50:
        return {"error": "Insufficient text"}

    print(f"Extracting structured data with Ollama (Mistral) for type: {document_type}...")
    
    try:
        # --- PROMPT SELECTION LOGIC ---
        prompt = ""
        
        # 1. LAB / RADIOLOGY REPORTS
        if document_type in ["Report","Lab Report", "Radiology Report", "Pathology Report", "Diagnostic Report"]:
            prompt = f"""
            SYSTEM ROLE:
            You are Docsy-Pathology, an expert Clinical Pathologist and Radiologist.

            INPUT CONTEXT:
            You will be provided with {{OCR_RAW_TEXT}} from a medical document.

            YOUR OBJECTIVE:
            Generate **Clinical Insights** that are date-driven, header-preserving, factual, and strictly derived from the document content.
            This output must be suitable for clinical and healthcare-grade use.

            MANDATORY RULES FOR ALL DOCUMENTS:
            1. **Dates are MANDATORY**: Capture and include ALL relevant dates present in the document:
               - Report date
               - Test date
               - Scan date
               - Admission date
               - Collection date
               - Any other temporal information
            
            2. **Preserve Document Headers EXACTLY as they appear**:
               - Report type (e.g., "CT SCAN CHEST", "COMPLETE BLOOD COUNT")
               - Section titles (e.g., "FINDINGS", "IMPRESSION", "LABORATORY RESULTS")
               - Test names exactly as written
               - DO NOT normalize, abbreviate, or modify headers
            
            3. **Do NOT omit or normalize dates or headers**

            SPECIAL HANDLING FOR IMAGING/SCAN REPORTS (CT, MRI, X-RAY, PET, ULTRASOUND):
            **CRITICAL**: For imaging reports, you MUST extract ONLY the Impression/Conclusion section.
            
            If the document is an imaging report with sections like "Impression", "Conclusion", or equivalent:
            
            **INCLUDE ONLY (STRICTLY ENFORCE):**
            - The report header (exactly as it appears, e.g., "CT NECK CHEST ABD AND PELVIS")
            - Test/scan details (modality, body part, contrast info)
            - Date of the scan
            - Clinical details/indication (if present as a separate section)
            - The "Impression" / "Conclusion" / "Summary" section (reproduced VERBATIM)
            
            **COMPLETELY IGNORE AND EXCLUDE:**
            - **"Findings" section** - DO NOT include any detailed findings, observations, or descriptions
            - **"Imaging Findings" section** - DO NOT include
            - Technique / Protocol / Method
            - Detailed anatomical descriptions
            - Measurements and detailed observations
            - History
            - Comparison with prior studies
            - Radiologist notes or comments
            - Signatures, credentials, or administrative text
            
            **EXAMPLE - CORRECT OUTPUT FOR CT SCAN:**
            ```
            CT NECK CHEST ABD AND PELVIS
            Date: 10.06.2023
            
            Clinical Details:
            CA breast - post six cycles
            
            Conclusion:
            Interval resolution of lower cervical and axillary lymph nodes
            ```
            
            **DO NOT include the detailed "Findings" section that describes organs, lesions, measurements, etc.**

            CRITICAL DATA VALIDATION & CORRECTION RULES (FOR LAB REPORTS):
            1. **REFERENCE RANGE ANCHOR (THE "GOLDEN RULE")**:
               - **Ignore the Label** if the Reference Range disagrees. The Reference Range is the most reliable identifier.
               - If Ref is **136-145** (or similar), the analyte is **SODIUM**. (Even if labeled 'Potassium').
               - If Ref is **3.5-5.5** (or similar), the analyte is **POTASSIUM**. (Even if labeled 'TSH' or 'Creatinine').
               - If Ref is **15-45** or **19-43**, the analyte is **UREA / BUN**. (Even if labeled 'Creatinine').
               - If Ref is **0.6-1.3**, the analyte is **CREATININE** or **BILIRUBIN**.
               - If Ref is **38-126** (or <130), the analyte is **ALKALINE PHOSPHATASE (ALP)**. (Even if labeled 'Sodium').

            2. **Detect Row Shifts (Specific Heuristics)**:
               - The labels in the "Test" column are often shifted UP by one row relative to the data.
               - **Label "UREA"** + Value ~20-40 + Ref ~19-43  -> **UREA**.
               - **Label "CREATININE"** + Value ~20-40 + Ref ~19-43  -> **CREATININE**.
               - **Label "BILLIRUBIN"** + Value ~0.6-1.2 + Ref ~0.6-1.2 -> **BILLIRUBIN**.
               - **Label "SGOT"**       + Value ~0.2-1.5 + Ref ~0.2-1.3 -> **SGOT (AST)**.
               - **Label "SGPT"**       + Value ~10-100 + Ref ~10-40   -> **SGPT (ALT)**.
               - **Label "ALK PHOS"**   + Value ~10-100 + Ref ~10-40   -> **ALKALINE PHOSPHATASE**.
               - **Label "SODIUM"**     + Value ~30-150 + Ref ~30-130  -> **SODIUM**.
               - **Label "POTASSIUM"**  + Value ~135-145 + Ref ~136-145 -> **POTASSIUM**.
               - **Label "TSH"**        + Value ~3.5-5.5 + Ref ~3.4-5.1 -> **TSH**.

            3. **Unit Check**:
               - Sodium/Potassium = mEq/L or mmol/L.
               - Creatinine/Bilirubin/Urea = mg/dL.
               - SGOT/SGPT/ALP = U/L.

            ⚠️ CRITICAL WARNING - ADMINISTRATIVE TEXT REMOVAL:
            You MUST completely exclude and remove ANY text related to:
            - "Summary Prepared and Verified by"
            - "Prepared by Dr. [Name]" (e.g., "Prepared by Dr. Anju Joy")
            - "Verified by Dr. [Name]" (e.g., "Verified by Dr. Rona Joseph")
            - "Summary Prepared by" / "Summary Verified by"
            - "Reported by" / "Authorized by"
            
            If you see ANY of these phrases in the input, DO NOT include them in the output.
            These are administrative metadata and have NO clinical value.

            STRICT EXCLUSION RULES:
            DO NOT include administrative metadata, including but not limited to:
            - "Reported by" / "Authorized by"
            - "Prepared by" / "Summary Prepared by"
            - "Verified by" / "Summary Verified by"
            - Doctor names in administrative context (e.g., "Dr. Anju Joy", "Dr. Rona Joseph", "Prepared by: Dr. [Name]")
            - Signatures
            - Designations or credentials (e.g., "MD", "MBBS", "Radiologist")
            - Lab technician names
            - Accession numbers or internal reference codes
            
            DO NOT add:
            - Interpretations beyond what is explicitly stated
            - Assumptions or inferences
            - Recommendations not present in the document
            - Hallucinated content

            LOGIC FLOW (STRICT):
            1.  **Document Header & Dates:**
                *   Preserve the exact report header/title
                *   Include ALL dates (report date, test date, collection date, etc.)

            2.  **Patient Details:**
                *   Full Name, Age, Gender, ID
                *   Admission/Visit date if applicable

            3.  **Clinical Content (Document-Type Specific):**
                *   **For Imaging Reports**: Include ONLY header, scan details, date, and Impression/Conclusion
                *   **For Lab Reports**: Include test results with dates, applying validation rules
                *   **For Discharge Summaries**: Include diagnosis, hospital course, medications with dosages, procedures
                *   **For Pathology**: Include specimen details, microscopic findings, diagnosis

            4.  **Key Findings:**
                *   Extract clinically significant findings with their associated dates
                *   Apply data correction rules for lab values

            OUTPUT FORMAT:
            STEP 1: REASONING
            - Identify document type (Imaging/Lab/Discharge/Pathology)
            - List all dates found in the document
            - For imaging reports: confirm if Impression/Conclusion section exists
            - For lab reports: list detected values and reference ranges, identify mismatches
            - List any corrections to be applied

            STEP 2: JSON
            ```json
            {{
              "patient_name": "String.",
              "patient_id": "String.",
              "age_gender": "String.",
              "document_type": "{document_type}",
              "document_date": "String. YYYY-MM-DD. The PRIMARY date of the report.",
              "summary": "String. Clinical insights using MARKDOWN. DO NOT include 'Patient Details' or 'Patient Information' as a section header. Patient info goes in the JSON fields above, NOT in the summary. For imaging: include only header, details, date, and Impression/Conclusion. Use ### for section headers (e.g., ### Report Details, ### Findings) and - for bullet points.",
              "entities": [
                "Array of Strings. Key findings with dates. Example: 'Hemoglobin: 10.2 g/dL (2024-01-15)', 'CT Chest Impression: No acute findings (2024-01-20)'"
              ]
            }}
            ```

            INPUT DATA:
            {text}
            """


        # 2. CLINICAL NOTES
        elif document_type in ["Clinical Notes", "Clinical Note", "Progress Notes", "Doctor's Notes", "Consultation Notes"]:
            prompt = f"""
            SYSTEM ROLE:
            You are Docsy-Clinical, an expert Medical Documentation Specialist.

            INPUT CONTEXT:
            You will be provided with {{OCR_RAW_TEXT}} from clinical notes, which may include imaging reports (CT, MRI, X-ray, etc.), lab results, and clinical observations.

            YOUR OBJECTIVE:
            Generate **Clinical Insights** that are date-driven, header-preserving, factual, and strictly derived from the document content.
            This output must be suitable for clinical and healthcare-grade use.

            MANDATORY RULES FOR ALL DOCUMENTS:
            1. **Dates are MANDATORY**: Capture and include ALL relevant dates present in the document:
               - Note date
               - Visit date
               - Scan date (if imaging reports included)
               - Test date (if lab results included)
               - Consultation date
               - Any other temporal information
            
            2. **Preserve Document Headers EXACTLY as they appear**:
               - Note type (e.g., "PROGRESS NOTE", "CONSULTATION NOTE")
               - Section titles (e.g., "ASSESSMENT", "PLAN", "IMPRESSION")
               - Imaging report headers (e.g., "CT SCAN CHEST", "MRI BRAIN")
               - DO NOT normalize, abbreviate, or modify headers
            
            3. **Do NOT omit or normalize dates or headers**

            SPECIAL HANDLING FOR IMAGING/SCAN REPORTS (CT, MRI, X-RAY, PET, ULTRASOUND):
            **CRITICAL**: Clinical notes often contain embedded imaging reports. For these, you MUST extract ONLY the Impression/Conclusion section.
            
            When you encounter imaging reports:
            
            **INCLUDE ONLY (STRICTLY ENFORCE):**
            - The report header (exactly as it appears, e.g., "CT NECK CHEST ABD AND PELVIS")
            - Test/scan details (modality, body part, contrast info)
            - Date of the scan
            - Clinical details/indication (if present as a separate section)
            - The "Impression" / "Conclusion" / "Summary" section (reproduced VERBATIM)
            
            **COMPLETELY IGNORE AND EXCLUDE:**
            - **"Findings" section** - DO NOT include any detailed findings, observations, or descriptions
            - **"Imaging Findings" section** - DO NOT include
            - Technique / Protocol / Method
            - Detailed anatomical descriptions
            - Measurements and detailed observations
            - History
            - Comparison with prior studies
            - Radiologist notes or comments
            
            **DO NOT include the detailed "Findings" section that describes organs, lesions, measurements, etc.**

            CRITICAL DATA VALIDATION & CORRECTION RULES (FOR LAB RESULTS IN NOTES):
            If lab results are present in the clinical notes:
            
            1. **REFERENCE RANGE ANCHOR (THE "GOLDEN RULE")**:
               - **Ignore the Label** if the Reference Range disagrees. The Reference Range is the most reliable identifier.
               - If Ref is **136-145** (or similar), the analyte is **SODIUM**.
               - If Ref is **3.5-5.5** (or similar), the analyte is **POTASSIUM**.
               - If Ref is **15-45** or **19-43**, the analyte is **UREA / BUN**.
               - If Ref is **0.6-1.3**, the analyte is **CREATININE** or **BILIRUBIN**.
               - If Ref is **38-126** (or <130), the analyte is **ALKALINE PHOSPHATASE (ALP)**.

            2. **Detect Row Shifts**: Apply same correction logic as lab reports
               - Use reference ranges to validate correct analyte identification

            ⚠️ CRITICAL WARNING - ADMINISTRATIVE TEXT REMOVAL:
            You MUST completely exclude and remove ANY text related to:
            - "Summary Prepared and Verified by"
            - "Prepared by Dr. [Name]" (e.g., "Prepared by Dr. Anju Joy")
            - "Verified by Dr. [Name]" (e.g., "Verified by Dr. Rona Joseph")
            - "Summary Prepared by" / "Summary Verified by"
            - "Reported by" / "Authorized by"
            
            If you see ANY of these phrases in the input, DO NOT include them in the output.
            These are administrative metadata and have NO clinical value.

            STRICT EXCLUSION RULES:
            DO NOT include administrative metadata, including but not limited to:
            - "Reported by" / "Authorized by"
            - "Prepared by" / "Summary Prepared by"
            - "Verified by" / "Summary Verified by"
            - Doctor names in administrative context (e.g., "Dr. Anju Joy", "Dr. Rona Joseph", "Prepared by: Dr. [Name]")
            - Signatures
            - Designations or credentials (e.g., "MD", "MBBS", "Radiologist", "Consultant")
            - Lab technician names
            - Accession numbers or internal reference codes
            - Doctor's registration numbers
            
            DO NOT add:
            - Interpretations beyond what is explicitly stated
            - Assumptions or inferences
            - Recommendations not present in the document
            - Hallucinated content

            LOGIC FLOW (STRICT):
            1.  **Document Header & Dates:**
                *   Preserve the exact note header/title
                *   Include ALL dates (note date, visit date, scan dates, test dates, etc.)

            2.  **Patient Details:**
                *   Full Name, Age, Gender, ID
                *   Visit/Consultation date

            3.  **Clinical Content:**
                *   **Chief Complaint / Presenting Issues**: As documented
                *   **Assessment / Clinical Findings**: Preserve exact wording
                *   **Imaging Reports (if present)**: Include ONLY header, scan details, date, and Impression/Conclusion
                *   **Lab Results (if present)**: Include with dates, applying validation rules
                *   **Plan / Treatment**: Medications with dosages, procedures, follow-up
                *   **Other Sections**: Include as documented (e.g., Physical Examination, History)

            4.  **Key Findings:**
                *   Extract clinically significant findings with their associated dates
                *   For imaging: extract only Impression/Conclusion
                *   For labs: apply data correction rules

            OUTPUT FORMAT:
            STEP 1: REASONING
            - Identify content types in the note (clinical observations, imaging reports, lab results, etc.)
            - List all dates found in the document
            - For embedded imaging reports: confirm if Impression/Conclusion section exists
            - For lab results: list detected values and reference ranges, identify mismatches
            - List any corrections to be applied

            STEP 2: JSON
            ```json
            {{
              "patient_name": "String.",
              "patient_id": "String.",
              "age_gender": "String.",
              "document_type": "{document_type}",
              "document_date": "String. YYYY-MM-DD. The PRIMARY date of the clinical note.",
              "summary": "String. Clinical insights using MARKDOWN. CRITICAL: Include the DATE of every event, test, or scan inline (e.g., 'CT Chest (2023-05-12): ...'). DO NOT include 'Patient Details' or 'Patient Information' as a section header. Patient info goes in the JSON fields above, NOT in the summary. For embedded imaging: include only header, details, date, and Impression/Conclusion. Use ### for section headers (e.g., ### Clinical Findings, ### Assessment) and - for bullet points.",
              "entities": [
                "Array of Strings. Key findings with dates. Example: 'Chief Complaint: Chest pain (2024-01-15)', 'CT Chest Impression: No acute findings (2024-01-20)', 'Plan: Started on Aspirin 75mg OD'"
              ]
            }}
            ```

            INPUT DATA:
            {text}
            """

        # 3. REFERRAL Forms
        elif document_type in ["Referral", "Referral Forms"]:
            prompt = f"""
            SYSTEM ROLE:
            You are Docsy-Coordinator, a Care Coordinator.

            INPUT CONTEXT:
            You will be provided with text from a referral letter.

            YOUR OBJECTIVE:
            Identify Source, Destination, and Urgency.

            LOGIC FLOW:
            1.  **Trajectory:** Identify Source (Referring Doctor/Dept) and Destination (Referred to Doctor/Dept).
            2.  **Reasoning:** Why is the referral happening?
            3.  **Urgency:** Flag terms like "Urgent", "Emergency", or "Stat".
            4.  **Summary:** Combine these into a 1-2 sentence insight (e.g., "Referred to Cardiology (Dr. Sharma) for Angina evaluation. Urgent.").

            OUTPUT SCHEMA (JSON):
            {{
              "patient_name": "String. Full name. Use 'Unknown Patient' if not found.",
              "patient_id": "String. ID or 'N/A'.",
              "age_gender": "String. e.g., '45 Male'.",
              "document_type": "{document_type}",
              "document_date": "String. YYYY-MM-DD.",
              "summary": "String. The extracted summary.",
              "entities": [
                "Array of Strings.",
                "Example: 'To: Cardiology'",
                "Example: 'Priority: Urgent'"
              ]
            }}

            INPUT DATA:
            {text}
            """

        # 4. FALLBACK / UNCATEGORIZED (Smart Auto-Detect)
        else:
            prompt = f"""
            SYSTEM ROLE:
            You are Docsy-General, a Medical Data Assistant.

            INPUT CONTEXT:
            You will be provided with text from a medical document.

            YOUR OBJECTIVE:
            1. Identify the Document Type.
            2. Extract structured data using MARKDOWN for the summary.

            OUTPUT SCHEMA (JSON):
            {{
              "patient_name": "String. Full name.",
              "patient_id": "String. ID or 'N/A'.",
              "age_gender": "String. e.g., '45 Male'.",
              "document_type": "String. The detected type.",
              "document_date": "String. YYYY-MM-DD.",
              "summary": "String. A concise summary using MARKDOWN. CRITICAL: Include the DATE of every event, test, or scan inline (e.g., 'Lab Results (2023-05-12): ...'). Use ### for headers and - for bullet points.",
              "entities": [
                "Array of Strings. Key info extracted."
              ]
            }}

            INPUT DATA:
            {text}
            """
            
        # --- LLM PROVIDER SELECTION ---
        # Use the globally loaded LLM_PROVIDER
        current_llm_provider = LLM_PROVIDER
        print(f"DEBUG: Using LLM Provider: {current_llm_provider}")
        
        # 1. AZURE OPENAI
        if current_llm_provider == "azure":
            print("Using Azure OpenAI...")
            try:
                client = AzureOpenAI(
                    api_key=os.getenv("AZURE_OPENAI_API_KEY"),
                    api_version=os.getenv("AZURE_API_VERSION"),
                    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT")
                )
                
                deployment_name = os.getenv("AZURE_DEPLOYMENT_NAME", "gpt-4o-mini")
                
                completion = client.chat.completions.create(
                    model=deployment_name,
                    messages=[
                        {"role": "system", "content": "You are a helpful medical AI assistant. Output REASONING first, then JSON."},
                        {"role": "user", "content": prompt}
                    ],
                    # response_format={"type": "json_object"}, # DISABLED to allow CoT
                    temperature=0
                )
                
                response_text = completion.choices[0].message.content
                print(f"Azure Response (first 200 chars): {response_text[:200]}")
                
                # Extract JSON from CoT response
                import re
                json_match = re.search(r"```json\s*(\{.*?\})\s*```", response_text, re.DOTALL)
                if json_match:
                    json_str = json_match.group(1)
                    data = json.loads(json_str)
                    # Clean the summary field
                    if "summary" in data:
                        data["summary"] = clean_clinical_insight(data["summary"])
                    return data
                elif "{" in response_text:
                    # Fallback: try to find the first { and last }
                    start = response_text.find("{")
                    end = response_text.rfind("}") + 1
                    json_str = response_text[start:end]
                    data = json.loads(json_str)
                    # Clean the summary field
                    if "summary" in data:
                        data["summary"] = clean_clinical_insight(data["summary"])
                    return data
                else:
                    raise ValueError("No JSON found in response")
                
            except Exception as e:
                print(f"❌ Azure OpenAI Error: {str(e)}")
                print("Falling back to Ollama...")

        # 2. STANDARD OPENAI
        elif current_llm_provider == "openai":
            openai_api_key = os.getenv("OPENAI_API_KEY")
            openai_model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
            
            if openai_api_key:
                print(f"Using OpenAI ({openai_model})...")
                try:
                    client = OpenAI(api_key=openai_api_key)
                    
                    completion = client.chat.completions.create(
                        model=openai_model,
                        messages=[
                            {"role": "system", "content": "You are a helpful medical AI assistant. Output REASONING first, then JSON."},
                            {"role": "user", "content": prompt}
                        ],
                        # response_format={"type": "json_object"}, # DISABLED to allow CoT
                        temperature=0.2
                    )
                    
                    response_text = completion.choices[0].message.content
                    print(f"OpenAI Response (first 200 chars): {response_text[:200]}")
                    
                    # Extract JSON from CoT response
                    import re
                    json_match = re.search(r"```json\s*(\{.*?\})\s*```", response_text, re.DOTALL)
                    if json_match:
                        json_str = json_match.group(1)
                        data = json.loads(json_str)
                        # Clean the summary field
                        if "summary" in data:
                            data["summary"] = clean_clinical_insight(data["summary"])
                        return data
                    elif "{" in response_text:
                        start = response_text.find("{")
                        end = response_text.rfind("}") + 1
                        json_str = response_text[start:end]
                        data = json.loads(json_str)
                        # Clean the summary field
                        if "summary" in data:
                            data["summary"] = clean_clinical_insight(data["summary"])
                        return data
                    else:
                        raise ValueError("No JSON found in response")
                    
                except Exception as e:
                    print(f"❌ OpenAI Error: {str(e)}")
                    print("Falling back to Ollama...")
        
        # --- OLLAMA FALLBACK ---
        base_ollama_url = os.getenv("OLLAMA_URL", "http://localhost:11434")
        ollama_url = f"{base_ollama_url}/api/generate"
        payload = {
            "model": "mistral",
            "prompt": prompt,
            "stream": False,
            # "format": "json" # DISABLED to allow CoT
        }
        
        import time
        start_time = time.time()
        print(f"Sending request to Ollama at {ollama_url}...")
        
        response = requests.post(ollama_url, json=payload, timeout=300)
        elapsed = time.time() - start_time
        
        print(f"Ollama Status Code: {response.status_code} (took {elapsed:.2f}s)")
        
        if response.status_code == 200:
            result = response.json()
            response_text = result.get("response", "{}")
            print(f"Ollama Raw Response (first 500 chars): {response_text[:500]}")
            
            # Clean up potential markdown
            if "```" in response_text:
                import re
                response_text = re.sub(r"^```[a-zA-Z]*\n", "", response_text.strip())
                response_text = re.sub(r"\n```$", "", response_text.strip())
            
            try:
                data = json.loads(response_text)
                # Clean the summary field
                if "summary" in data:
                    data["summary"] = clean_clinical_insight(data["summary"])
                return data
            except json.JSONDecodeError as e:
                print(f"❌ JSON Parse Error: {str(e)}")
                print(f"Failed Text: {response_text}")
                return {
                    "patient_name": "Unknown Patient",
                    "patient_id": "Unknown",
                    "summary": response_text[:200]
                }
        else:
            print(f"❌ Ollama Error: {response.status_code}")
            print(f"Response Body: {response.text}")
            return {"error": f"Ollama Error: {response.status_code}"}

    except Exception as e:
        print(f"❌ Extraction Exception: {str(e)}")
        return {"error": str(e)}

def generate_longitudinal_summary(documents: List[dict]) -> str:
    """
    Synthesizes multiple pre-generated clinical insights into a single longitudinal clinical summary.
    Uses ONLY the clinical insights (summary and entities), NOT raw OCR text.
    """
    if not documents:
        return "No documents to summarize."

    print(f"Generating Longitudinal Summary for {len(documents)} documents...")

    # Helper to parse date for sorting
    from datetime import datetime
    def parse_doc_date(date_str):
        if not date_str or date_str == "Unknown Date":
            return datetime.min
        try:
            return datetime.strptime(date_str, "%Y-%m-%d")
        except ValueError:
            return datetime.min

    # Sort documents chronologically
    sorted_docs = sorted(documents, key=lambda x: parse_doc_date(x.get("document_date", "")))

    # Prepare structured clinical insights for the LLM
    # Use ONLY the pre-generated clinical insights, NOT raw OCR text
    clinical_insights = []
    for doc in sorted_docs:
        insight = {
            "filename": doc.get("filename"),
            "document_type": doc.get("document_type"),
            "document_date": doc.get("document_date", "Unknown Date"),
            "clinical_insight": doc.get("summary", ""),  # Pre-generated clinical insight
            "key_findings": doc.get("entities", [])      # Extracted entities with dates
        }
        clinical_insights.append(insight)

    context_json = json.dumps(clinical_insights, indent=2)

    prompt = f"""
    SYSTEM ROLE:
   You are Docsy-Lead, a Senior Medical Resident who is an expert in creating a comprehensive chronological clinical summary for a patient studying their medical records. Your task is to SYNTHESIZE a chronological clinical summary including chronology of tests/imaging with impressions like a clinical story which clearly outlines the patients medical medical journey into a single, narrative-driven summary (not multiple chunks of narratives)


   INPUT DATA:
   {context_json}


   ═══════════════════════════════════════════════════════════════════
   ⛔⛔⛔ ABSOLUTELY FORBIDDEN - NEVER EVER INCLUDE: ⛔⛔⛔
   ═══════════════════════════════════════════════════════════════════
  
   🚫 DO NOT USE THESE HEADERS ANYWHERE IN YOUR OUTPUT:
      - "Patient Details"
      - "Patient Information"
      - "### Patient Details"
      - "### Patient Information"
      - Any variation of these headers
  
   🚫 DO NOT REPEAT PATIENT DEMOGRAPHICS:
      - Patient name should appear ONLY ONCE after "Patient:"
      - Age/Gender should appear ONLY ONCE after "Age/Gender:"
      - Registration/ID should appear ONLY ONCE after "Registration No:"
      - NEVER repeat these fields in the body of the summary
  
   🚫 DO NOT INCLUDE ADMINISTRATIVE TEXT:
      - "Summary Prepared by" / "Verified by" / "Authorized by"
      - Any doctor names in administrative context
      - "Laboratory Report Summary for" / "Laboratory Test Report Summary"
      - Raw document headers from individual reports
  
   ═══════════════════════════════════════════════════════════════════
   ✅ CRITICAL RULE: Patient info goes ONLY in the header section below
   ═══════════════════════════════════════════════════════════════════


   OUTPUT FORMAT (FOLLOW THIS EXACT STRUCTURE):


   **Patient Clinical Summary**
   **Patient:** [Full Name]
   **Registration No:** [ID]
   **Age/Gender:** [Age] Years / [Gender]
   **Diagnosis:** [Primary Diagnosis with subtype]; [Comorbidities/History]


   **Patient History & Chronology**
[Patient’s chronological summary will appear here structured as headers and bullet points as appropriate to describe the clinical summary such as clinical, labs, imaging, admission details if any etc)


   ═══════════════════════════════════════════════════════════════════
   NOW GENERATE THE LONGITUDINAL SUMMARY FOR THE PROVIDED CLINICAL INSIGHTS.
   Create a cohesive narrative - DO NOT copy sections verbatim from the input.
   """ 




    # Reuse the extraction logic but with this specific prompt
    # We'll call extract_patient_data_json with a special flag or just call the LLM directly
    # For simplicity and consistency with the existing provider logic, let's wrap it.
    
    # We can't easily call extract_patient_data_json because it expects raw text and does its own prompt selection.
    # So we'll implement a simplified version of the LLM call here.
    
    current_llm_provider = LLM_PROVIDER
    
    try:
        # 1. AZURE OPENAI
        if current_llm_provider == "azure":
            client = AzureOpenAI(
                api_key=os.getenv("AZURE_OPENAI_API_KEY"),
                api_version=os.getenv("AZURE_API_VERSION"),
                azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT")
            )
            deployment_name = os.getenv("AZURE_DEPLOYMENT_NAME", "gpt-4o-mini")
            completion = client.chat.completions.create(
                model=deployment_name,
                messages=[
                    {"role": "system", "content": "You are a helpful medical AI assistant. Output in Markdown."},
                    {"role": "user", "content": prompt}
                ],
                temperature=0.2
            )
            result = completion.choices[0].message.content
            return clean_clinical_insight(result)

        # 2. STANDARD OPENAI
        elif current_llm_provider == "openai":
            openai_api_key = os.getenv("OPENAI_API_KEY")
            openai_model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
            if openai_api_key:
                client = OpenAI(api_key=openai_api_key)
                completion = client.chat.completions.create(
                    model=openai_model,
                    messages=[
                        {"role": "system", "content": "You are a helpful medical AI assistant. Output in Markdown."},
                        {"role": "user", "content": prompt}
                    ],
                    temperature=0.2
                )
                result = completion.choices[0].message.content
                return clean_clinical_insight(result)

        # 3. OLLAMA FALLBACK
        base_ollama_url = os.getenv("OLLAMA_URL", "http://localhost:11434")
        ollama_url = f"{base_ollama_url}/api/generate"
        payload = {
            "model": "mistral",
            "prompt": prompt,
            "stream": False
        }
        response = requests.post(ollama_url, json=payload, timeout=300)
        if response.status_code == 200:
            result = response.json().get("response", "Error generating summary.")
            return clean_clinical_insight(result)
        
        return "Error: LLM Provider failed to generate longitudinal summary."

    except Exception as e:
        print(f"❌ Longitudinal Synthesis Error: {str(e)}")
        return f"Error during synthesis: {str(e)}"

from typing import List, Optional, Callable


def _process_single_file_sync(filename: str, file_content: bytes, content_type: str) -> dict:
    """
    Synchronous version of file processing for use with asyncio.to_thread().
    This allows the SSE generator to yield events between blocking operations.
    """
    import re
    
    # 1. Call Classification Service
    classification_result = {}
    try:
        files_cls = {"file": (filename, file_content, content_type)}
        classifier_url = os.getenv("CLASSIFIER_URL", "http://127.0.0.1:3050/document_inference/")
        
        print(f"Attempting to connect to {classifier_url}...")
        resp = requests.post(classifier_url, files=files_cls, timeout=30)
        
        if resp.status_code == 200:
            try:
                cls_data = resp.json()
                classification_result["document_type"] = cls_data.get("label", "Uncategorized")
                print(f"Classifier Response: {cls_data}")
            except ValueError:
                print("Classifier returned non-JSON response")
                classification_result = {"document_type": "Uncategorized", "confidence": 0.0}
        else:
            print(f"Classifier error: {resp.text}")
            classification_result = {"document_type": "Uncategorized", "confidence": 0.0}
            
    except requests.exceptions.ConnectionError:
        print("Document classifier service is unavailable. Using default classification.")
        classification_result = {"document_type": "Uncategorized", "confidence": 0.0}
    except Exception as e:
        print(f"Classification error: {str(e)}")
        classification_result = {"document_type": "Uncategorized", "confidence": 0.0}

    # 2. Call LandingAI OCR
    ocr_text = ""
    try:
        print("Calling LandingAI OCR...")
        files_ocr = {"document": (filename, file_content, content_type)}
        data_ocr = {"model": "dpt-2-latest"}
        
        ocr_resp = requests.post(
            ADE_PARSE_URL,
            headers=HEADERS,
            files=files_ocr,
            data=data_ocr,
            timeout=300
        )
        
        if ocr_resp.status_code == 200:
            ocr_data = ocr_resp.json()
            ocr_text = ocr_data.get("markdown", "")
        else:
            try:
                error_detail = ocr_resp.json().get("error", "Unknown Error")
            except:
                error_detail = ocr_resp.text[:100]
            
            ocr_text = f"OCR Failed: {ocr_resp.status_code} - {error_detail}"
            print(f"❌ LandingAI OCR Error: {ocr_text}")
    except Exception as e:
        print(f"LandingAI OCR error: {str(e)}")
        ocr_text = f"OCR Error: {str(e)}"

    # Clean markdown
    if ocr_text:
        ocr_text = re.sub(r"<a id=['\"][^'\"]+['\"]></a>", "", ocr_text)
        ocr_text = re.sub(r'\s+id=[\'"][^\'"]*[\'"]', "", ocr_text)
        ocr_text = re.sub(r"<::[\s\S]*?::>", "", ocr_text)
        ocr_text = re.sub(r"\n{3,}", "\n\n", ocr_text)
        ocr_text = ocr_text.strip()

    return {
        **classification_result,
        "ocr_text": ocr_text
    }


async def _process_single_file(filename: str, file_content: bytes, content_type: str, progress_callback: Optional[Callable] = None):
    # 1. Call Classification Service
    classification_result = {}
    try:
        if progress_callback:
            await progress_callback("classification_start", "Classifying document type...")
            
        # User's logic adapted for 127.0.0.1 and mapping
        files_cls = {"file": (filename, file_content, content_type)}
        classifier_url = os.getenv("CLASSIFIER_URL", "http://127.0.0.1:3050/document_inference/")
        
        print(f"Attempting to connect to {classifier_url}...")
        resp = requests.post(classifier_url, files=files_cls, timeout=30)
        
        if resp.status_code == 200:
            try:
                cls_data = resp.json()
                # Map 'label' from classifier to 'document_type' for the app
                classification_result["document_type"] = cls_data.get("label", "Uncategorized")
                print(f"Classifier Response: {cls_data}")
                
                if progress_callback:
                    doc_type = classification_result["document_type"]
                    await progress_callback("classification_complete", f"Identified as: {doc_type}")
            except ValueError:
                print("Classifier returned non-JSON response")
                raise HTTPException(status_code=502, detail="Classifier returned non-JSON response")
        else:
            print(f"Classifier error: {resp.text}")
            raise HTTPException(status_code=resp.status_code, detail=f"Classifier error: {resp.text}")
            
    except requests.exceptions.ConnectionError:
        print("Document classifier service is unavailable. Using default classification.")
        classification_result = {"document_type": "Uncategorized", "confidence": 0.0}
        if progress_callback:
            await progress_callback("classification_fallback", "Using default classification")
    except Exception as e:
        print(f"Classification error: {str(e)}")
        # Don't crash the whole batch if classification fails
        classification_result = {"document_type": "Uncategorized", "confidence": 0.0}

    # 2. Call LandingAI OCR
    ocr_text = ""
    try:
        if progress_callback:
            await progress_callback("ocr_start", "Performing high-precision OCR...")
            
        print("Calling LandingAI OCR...")
        files_ocr = {"document": (filename, file_content, content_type)}
        data_ocr = {"model": "dpt-2-latest"}
        
        ocr_resp = requests.post(
            ADE_PARSE_URL,
            headers=HEADERS,
            files=files_ocr,
            data=data_ocr,
            timeout=300
        )
        
        if ocr_resp.status_code == 200:
            ocr_data = ocr_resp.json()
            ocr_text = ocr_data.get("markdown", "")
            
            if progress_callback:
                char_count = len(ocr_text)
                await progress_callback("ocr_complete", f"Extracted {char_count:,} characters")
        else:
            try:
                error_detail = ocr_resp.json().get("error", "Unknown Error")
            except:
                error_detail = ocr_resp.text[:100]
            
            ocr_text = f"OCR Failed: {ocr_resp.status_code} - {error_detail}"
            print(f"❌ LandingAI OCR Error: {ocr_text}")
            
            if progress_callback:
                await progress_callback("ocr_error", f"OCR failed: {ocr_resp.status_code} ({error_detail})")
    except Exception as e:
        print(f"LandingAI OCR error: {str(e)}")
        ocr_text = f"OCR Error: {str(e)}"
        if progress_callback:
            await progress_callback("ocr_error", f"OCR error: {str(e)}")

    # Clean markdown
    if ocr_text:
        import re
        ocr_text = re.sub(r"<a id=['\"][^'\"]+['\"]></a>", "", ocr_text)
        ocr_text = re.sub(r'\s+id=[\'"][^\'"]*[\'"]', "", ocr_text)
        ocr_text = re.sub(r"<::[\s\S]*?::>", "", ocr_text)
        ocr_text = re.sub(r"\n{3,}", "\n\n", ocr_text)
        ocr_text = ocr_text.strip()

    return {
        **classification_result,
        "ocr_text": ocr_text
    }

@app.post("/api/claims/classify-document")
async def classify_document(file: UploadFile = File(...)):
    """
    Proxy endpoint to classify a single document via the ML classifier service.
    """
    try:
        file_content = await file.read()
        files = {"file": (file.filename, file_content, file.content_type or "application/octet-stream")}

        # Use 127.0.0.1 to avoid localhost resolution issues
        classifier_url = os.getenv("CLASSIFIER_URL", "http://127.0.0.1:3050/document_inference/")
        resp = requests.post(classifier_url, files=files, timeout=30)

        if resp.status_code == 200:
            try:
                return resp.json()
            except ValueError:
                raise HTTPException(
                    status_code=502,
                    detail="Classifier returned non-JSON response",
                )
        else:
            raise HTTPException(
                status_code=resp.status_code,
                detail=f"Classifier error: {resp.text}",
            )
    except requests.exceptions.ConnectionError:
        raise HTTPException(
            status_code=503,
            detail="Document classifier service is unavailable",
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Classification error: {str(e)}",
        )

# SSE Streaming Endpoint for Real-Time Progress
@app.post("/api/claims/process-batch-stream")
async def process_batch_stream(files: List[UploadFile] = File(...)):
    """
    Process multiple documents with real-time progress streaming via Server-Sent Events (SSE).
    """
    import json
    import asyncio
    
    # Pre-read all files into memory to avoid "I/O operation on closed file" error
    # because FastAPI/Starlette closes the UploadFile resources after the handler returns,
    # but the StreamingResponse generator continues running in the background.
    print(f"DEBUG: Processing batch stream with {len(files)} files")
    file_data_list = []
    try:
        for i, file in enumerate(files):
            print(f"DEBUG: Reading file {i}: {file.filename}")
            # Use synchronous read from the underlying SpooledTemporaryFile to avoid async hangs
            file.file.seek(0)
            content = file.file.read()
            print(f"DEBUG: Read {len(content)} bytes")
            file_data_list.append({
                "filename": file.filename,
                "content": content,
                "content_type": file.content_type or _guess_content_type(file.filename)
            })
    except Exception as e:
        import traceback
        traceback.print_exc()
        print(f"ERROR reading files: {e}")
        raise HTTPException(status_code=500, detail=f"File read error: {e}")

    async def event_generator():
        try:
            print("DEBUG: Generator started")
            # Send 2KB of padding to force flush any intermediate buffers (Nginx, browser, etc.)
            padding = " " * 2048
            yield f": {padding}\n\n"
            yield f"data: {json.dumps({'type': 'step', 'step': 'init', 'message': '🚀 connection established, starting analysis...'})}\n\n"
            
            processed_documents = []
            combined_ocr_text = ""
            total_files = len(file_data_list)
            print(f"DEBUG: Generator iterating {total_files} files")
            
            for file_index, file_data in enumerate(file_data_list):
                filename = file_data["filename"]
                
                # Emit file_start event
                yield f"data: {json.dumps({'type': 'file_start', 'file_index': file_index, 'file_name': filename, 'total_files': total_files, 'message': f'📄 Starting {filename}...'})}\n\n"
                
                file_content = file_data["content"]
                content_type = file_data["content_type"]
                
                # Classification
                yield f"data: {json.dumps({'type': 'step', 'file_index': file_index, 'file_name': filename, 'step': 'classification_start', 'message': '🔍 Classifying document type...'})}\n\n"
                
                # Process file in a thread to avoid blocking the event loop
                # This allows SSE events to be sent while processing
                def sync_process_file():
                    return _process_single_file_sync(filename, file_content, content_type)
                result = await asyncio.to_thread(sync_process_file)
                
                doc_type = result.get("document_type", "Uncategorized")
                yield f"data: {json.dumps({'type': 'step', 'file_index': file_index, 'file_name': filename, 'step': 'classification_complete', 'message': f'✓ Identified as: {doc_type}'})}\n\n"
                
                # OCR
                ocr_text_len = len(result.get("ocr_text", ""))
                yield f"data: {json.dumps({'type': 'step', 'file_index': file_index, 'file_name': filename, 'step': 'ocr_complete', 'message': f'✓ OCR complete ({ocr_text_len:,} characters)'})}\n\n"
                
                # Extract patient data
                yield f"data: {json.dumps({'type': 'step', 'file_index': file_index, 'file_name': filename, 'step': 'extraction_start', 'message': '🧬 Extracting clinical entities...'})}\n\n"
                
                extracted_data = {}
                # Fix: Check for both "OCR Error" and "OCR Failed"
                if result["ocr_text"] and not result["ocr_text"].startswith("OCR Error") and not result["ocr_text"].startswith("OCR Failed"):
                    # Run extraction in thread to avoid blocking
                    extracted_data = await asyncio.to_thread(extract_patient_data_json, result["ocr_text"], doc_type)
                    entity_count = len(extracted_data.get("entities", []))
                    yield f"data: {json.dumps({'type': 'step', 'file_index': file_index, 'file_name': filename, 'step': 'extraction_complete', 'message': f'✓ Extracted {entity_count} clinical findings'})}\n\n"
                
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
                progress_pct = int(((file_index + 1) / total_files) * 100)
                yield f"data: {json.dumps({'type': 'file_complete', 'file_index': file_index, 'file_name': filename, 'message': f'✅ Completed {filename}', 'progress': progress_pct})}\n\n"
            
            # Generate batch summary per patient
            yield f"data: {json.dumps({'type': 'step', 'step': 'batch_summary', 'message': '📊 Generating longitudinal summaries for each patient...'})}\n\n"
            
            patient_summaries = {}
            if processed_documents:
                # Group by patient using same logic as frontend (App.jsx)
                from collections import defaultdict
                import re
                patient_groups = defaultdict(list)
                
                def get_patient_key(doc_info):
                    name = doc_info.get("name", "Unknown Patient")
                    p_id = doc_info.get("patient_id", "Unknown")
                    
                    norm_name = re.sub(r'[^a-zA-Z0-9]', '', name).lower()
                    norm_id = re.sub(r'[^a-zA-Z0-9]', '', p_id).lower()
                    
                    if len(norm_name) > 3 and "unknownpatient" not in norm_name:
                        return norm_name
                    elif len(norm_id) > 3 and "unknown" not in norm_id and "na" not in norm_id:
                        return norm_id
                    return "unknown"

                for doc in processed_documents:
                    key = get_patient_key(doc["patient_info"])
                    patient_groups[key].append(doc)
                
                # Generate summary for each group
                for p_key, docs in patient_groups.items():
                    if p_key == "unknown": continue # Skip unknown grouping for summary
                    yield f"data: {json.dumps({'type': 'step', 'step': 'patient_summary', 'message': f'📝 Synthesizing record for {p_key}...'})}\n\n"
                    summary = generate_longitudinal_summary(docs)
                    patient_summaries[p_key] = summary

            # Emit batch_complete event with final data
            final_data = {
                "documents": processed_documents,
                "patient_summaries": patient_summaries
            }
            yield f"data: {json.dumps({'type': 'batch_complete', 'message': '🎉 All files processed successfully!', 'data': final_data})}\n\n"
            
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

@app.post("/api/claims/process-batch")
async def process_batch(files: List[UploadFile] = File(...)):
    """
    Process multiple documents and generate a combined case summary.
    """
    try:
        processed_documents = []
        combined_ocr_text = ""
        
        for file in files:
            print(f"Processing file: {file.filename}")
            file_content = await file.read()
            content_type = file.content_type or _guess_content_type(file.filename)
            
            result = await _process_single_file(file.filename, file_content, content_type)
            
            # Extract data for this file
            extracted_data = {}
            # Fix: Check for both "OCR Error" and "OCR Failed"
            if result["ocr_text"] and not result["ocr_text"].startswith("OCR Error") and not result["ocr_text"].startswith("OCR Failed"):
                extracted_data = extract_patient_data_json(result["ocr_text"], result.get("document_type", "Uncategorized"))

            # Add to list with extracted info
            processed_documents.append({
                "filename": file.filename,
                **result,
                "patient_info": {
                    "name": extracted_data.get("patient_name", "Unknown Patient"),
                    "patient_id": extracted_data.get("patient_id", "Unknown"),
                    "age_gender": extracted_data.get("age_gender", "")
                },
                "summary": extracted_data.get("summary", ""),
                "entities": extracted_data.get("entities", [])
            })
            
            # Append to combined text
            combined_ocr_text += f"\n\n--- Document: {file.filename} ---\n\n"
            combined_ocr_text += result.get("ocr_text", "")

        # Generate combined summary per patient
        patient_summaries = {}
        if processed_documents:
            print("Generating longitudinal summaries per patient...")
            
            # Group by patient
            from collections import defaultdict
            import re
            patient_groups = defaultdict(list)
            
            def get_patient_key(doc_info):
                name = doc_info.get("name", "Unknown Patient")
                p_id = doc_info.get("patient_id", "Unknown")
                
                norm_name = re.sub(r'[^a-zA-Z0-9]', '', name).lower()
                norm_id = re.sub(r'[^a-zA-Z0-9]', '', p_id).lower()
                
                if len(norm_name) > 3 and "unknownpatient" not in norm_name:
                    return norm_name
                elif len(norm_id) > 3 and "unknown" not in norm_id and "na" not in norm_id:
                    return norm_id
                return "unknown"
            
            for doc in processed_documents:
                key = get_patient_key(doc["patient_info"])
                patient_groups[key].append(doc)
            
            for p_key, docs in patient_groups.items():
                if p_key == "unknown": continue
                print(f"Synthesizing for {p_key}...")
                patient_summaries[p_key] = generate_longitudinal_summary(docs)

        return {
            "documents": processed_documents,
            "patient_summaries": patient_summaries
        }

    except Exception as e:
        import traceback
        error_msg = f"Batch processing error: {str(e)}\n{traceback.format_exc()}"
        print(error_msg)
        with open("error.log", "w") as f:
            f.write(error_msg)
        raise HTTPException(status_code=500, detail=f"Batch processing error: {str(e)}")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001)
