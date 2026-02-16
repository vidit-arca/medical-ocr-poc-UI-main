export const mockBatch = {
    stats: { total: 12, patients: 2, timestamp: "2026-01-13" },
    tree: [
      {
        id: "p1",
        name: "Rajesh Kumar",
        details: "58/M | UHID-10293",
        children: {
          referrals: { count: 0, docs: [] },
          clinical_notes: { count: 0, docs: [] },
          prescriptions: { 
            count: 1, 
            docs: [
               { 
                 id: "rx1", 
                 date: "2024-01-15", 
                 summary: "Metformin 500mg", 
                 fullText: "Dr. A. Sharma, MD (Medicine)\nReg No: 44221\nCity Hospital, New Delhi\n\nDate: 15/01/2024\nPatient: Rajesh Kumar (58/M)\n\nRx:\n1. Tab. Metformin 500mg SR\n   - 1 tablet twice daily (after meals) x 30 days\n\n2. Tab. Atorvastatin 10mg\n   - 1 tablet at bedtime x 30 days\n\n3. Cap. Pantoprazole 40mg\n   - 1 tablet empty stomach OD x 5 days\n\nAdvice:\n- Low salt, low fat diet.\n- Daily brisk walking for 30 mins.\n- Review with FBS/PPBS in 1 month.\n\nSd/-\nDr. Sharma", 
                 insight: "New prescription for Type 2 Diabetes and Dyslipidemia. Lifestyle modifications advised.",
                 entities: ["Metformin 500mg", "Atorvastatin 10mg", "Pantoprazole"],
                 confidence: "high"
               }
            ] 
          },
          reports: { 
            count: 3, 
            docs: [
               { 
                 id: "lab1", 
                 date: "2024-01-10", 
                 summary: "HbA1c: 8.2%", 
                 fullText: "DIAGNOSTIC CENTRE REPORT\nPatient Name: Rajesh Kumar\nAge: 58 Yrs  Sex: Male\nRef By: Dr. A. Sharma\n\nTEST: GLYCOSYLATED HEMOGLOBIN (HbA1c)\nMethod: HPLC\n\nResult: 8.2 %\n\nReference Range:\nNon-Diabetic: 4.0 - 5.6 %\nPre-Diabetic: 5.7 - 6.4 %\nDiabetic: > 6.5 %\n\nIMPRESSION:\nConsistent with Type 2 Diabetes Mellitus.\nThe patient has poor glycemic control. Values above 8% suggest increased risk of long-term complications.\n\n---End of Report---", 
                 insight: "Critical Alert: HbA1c is 8.2%, indicating uncontrolled diabetes.",
                 entities: ["HbA1c: 8.2%", "Type 2 Diabetes Mellitus"],
                 confidence: "high"
               },
               { 
                 id: "lab2", 
                 date: "2024-01-10", 
                 summary: "Lipid Profile", 
                 fullText: "LIPID PROFILE TEST\nSample Date: 10/01/2024\n\n1. TOTAL CHOLESTEROL\n   Result: 240 mg/dL  (High)\n   Ref: < 200 mg/dL\n\n2. TRIGLYCERIDES\n   Result: 180 mg/dL  (Borderline)\n   Ref: < 150 mg/dL\n\n3. HDL CHOLESTEROL (Good)\n   Result: 35 mg/dL   (Low)\n   Ref: > 40 mg/dL\n\n4. LDL CHOLESTEROL (Bad)\n   Result: 169 mg/dL  (High)\n   Ref: < 100 mg/dL\n\nNote: Dyslipidemia pattern consistent with Metabolic Syndrome.", 
                 insight: "Patient exhibits mixed dyslipidemia with elevated LDL and low HDL.",
                 entities: ["Total Cholesterol: 240", "LDL Cholesterol: 169", "Metabolic Syndrome"],
                 confidence: "medium"
               },
               { 
                 id: "img1", 
                 date: "2024-01-12", 
                 summary: "USG Abdomen", 
                 fullText: "ULTRASOUND WHOLE ABDOMEN\nProbe: 3.5 MHz Convex\n\nLIVER:\nNormal in size (13.5 cm). Parenchymal echotexture is increased (bright liver). No focal lesions seen.\n\nIMPRESSION:\nFeatures suggestive of Grade 1 Fatty Liver.\nNo other significant abnormality detected.", 
                 insight: "Ultrasound confirms Grade 1 Fatty Liver. No gallstones or renal issues.",
                 entities: ["Bright Liver", "Grade 1 Fatty Liver"],
                 confidence: "high"
               }
            ] 
          },
          others: { count: 0, docs: [] }
        }
      },
      {
        id: "p2",
        name: "Sita Devi",
        details: "32/F | UHID-9921",
        children: {
          reports: { count: 1, docs: [{ id: "doc201", date: "2023-12-20", summary: "Thyroid Profile", fullText: "THYROID FUNCTION TEST\n\nTSH (Thyroid Stimulating Hormone): 2.5 uIU/mL (Normal: 0.27-4.2)\n\nImpression: Euthyroid Status.", insight: "Thyroid function is completely normal.", entities: ["Euthyroid Status", "TSH: 2.5"], confidence: "high" }] },
          clinical_notes: { count: 0, docs: [] },
          prescriptions: { count: 0, docs: [] },
          referrals: { count: 0, docs: [] },
          others: { count: 1, docs: [{ id: "doc202", date: "2023-12-20", summary: "Aadhaar Card", fullText: "GOVERNMENT OF INDIA\nName: Sita Devi\nUID: 4444 2222 1111\nAddress: H.No 12, Gandhi Nagar, Delhi.\n[QR CODE DATA VERIFIED]", insight: "Identity Verified against hospital records.", entities: ["UID: 4444 2222 1111", "Sita Devi"], confidence: "high" }] }
        }
      },
      {
        id: "uncategorized",
        name: "Uncategorized",
        details: "Needs Review",
        children: {
          others: { 
            count: 1, 
            docs: [
              { 
                id: "u1", 
                date: "2023-11-01", 
                summary: "Blurred Bill", 
                fullText: "INVOICE #00992\nDate: ...1/11/2023\n\nTotal: [ILLEGIBLE]\n\n(Scan quality too poor for extraction)", 
                insight: "Document is blurry. Financial values cannot be extracted with confidence.", 
                entities: ["Invoice #00992"],
                confidence: "low"
              }
            ] 
          }
        }
      }
    ]
  };