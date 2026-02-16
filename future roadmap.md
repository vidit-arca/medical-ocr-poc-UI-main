🎯 My Recommendation: Two API Calls
I think splitting into two API calls is better for your use case. Here's why:

Key Benefits for Medical Documents:
Review Before Summary 🏥
Doctors can review individual clinical insights for accuracy
Can spot OCR errors or misclassifications before summary
Medical data requires human validation
Incremental Workflow 📈
Upload batch 1 → Review insights → Upload batch 2 → Regenerate summary
Add new documents to existing patient without reprocessing old ones
Cost Efficiency 💰
Clinical insights are expensive (OCR + LLM)
Longitudinal summary is cheap (just LLM on structured data)
Can regenerate summary multiple times without cost
Better Error Handling 🛡️
If summary generation fails (LLM timeout, etc.), don't lose insights
Can retry summary without redoing OCR (expensive)
Future Features 🚀
Can add "Edit Clinical Insight" before summary
Can generate different summary formats (detailed vs brief)
Can filter which documents to include in summary
📋 Proposed Architecture
API 1: Process Documents (Existing, but remove longitudinal summary)
POST /api/claims/process-batch-stream
Input: Files
Output: Clinical insights for each document
Stores: Clinical insights in database/session
API 2: Generate Longitudinal Summary (New)
POST /api/claims/generate-longitudinal-summary
Input: Patient ID or list of document IDs
Output: Longitudinal summary
Uses: Stored clinical insights (not raw OCR)
Frontend Flow:
1. User uploads documents
   ↓
2. API 1 processes → Clinical insights displayed
   ↓
3. User reviews insights (optional)
   ↓
4. User clicks "Generate Summary" button
   ↓
5. API 2 generates → Longitudinal summary displayed
⚖️ Final Verdict
Split into two API calls because:

✅ Better UX for medical workflows (review before summary)
✅ More flexible and scalable
