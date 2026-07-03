import React, { useState, useRef, useEffect } from "react";
import { Invoice, UserProfile } from "../types";
import { compressImage, fileToBase64, detectDuplicateInvoice, formatCurrency } from "../utils";
import { 
  Upload, 
  Camera, 
  FileImage, 
  FileText, 
  AlertTriangle, 
  Check, 
  RotateCw, 
  X, 
  HelpCircle,
  HelpCircle as QuestionIcon,
  Sparkles,
  RefreshCw,
  FolderOpen
} from "lucide-react";
import { doc, setDoc, collection } from "firebase/firestore";
import { db } from "../lib/firebase";

interface UploadViewProps {
  userProfile: UserProfile | null;
  existingInvoices: Invoice[];
  onUploadSuccess: () => void;
  workspaceCurrency: string;
}

export default function UploadView({ userProfile, existingInvoices, onUploadSuccess, workspaceCurrency }: UploadViewProps) {
  const [fileBase64, setFileBase64] = useState<string>("");
  const [fileMimeType, setFileMimeType] = useState<string>("");
  const [fileName, setFileName] = useState<string>("");
  
  // App state
  const [status, setStatus] = useState<"idle" | "compressing" | "extracting" | "review" | "saving">("idle");
  const [loadingTip, setLoadingTip] = useState("Initializing Gemini AI parser...");
  const [error, setError] = useState("");
  
  // Form fields for Review
  const [shopName, setShopName] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [productName, setProductName] = useState("");
  const [brand, setBrand] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(0);
  const [total, setTotal] = useState(0);
  const [tax, setTax] = useState(0);
  const [grandTotal, setGrandTotal] = useState(0);
  const [category, setCategory] = useState<any>("Others");
  const [confidence, setConfidence] = useState<{ [field: string]: boolean }>({});

  // Duplicate Warning Modal
  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);

  // In-app Camera state
  const [showCameraModal, setShowCameraModal] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Rotating loading tips for better UX
  useEffect(() => {
    let interval: any;
    if (status === "extracting") {
      const tips = [
        "Analyzing receipt structure...",
        "Calling server-side Gemini 2.5 Flash model...",
        "Reading line items & total calculations...",
        "Extracting tax and GST/VAT details...",
        "Auto-categorizing items to Grocery/Electronics/Others...",
        "Calculating extraction confidence metrics..."
      ];
      let index = 0;
      setLoadingTip(tips[0]);
      interval = setInterval(() => {
        index = (index + 1) % tips.length;
        setLoadingTip(tips[index]);
      }, 3500);
    }
    return () => clearInterval(interval);
  }, [status]);

  // Recalculate Subtotal + Tax = Grand Total if user edits
  useEffect(() => {
    if (status === "review") {
      const calculatedTotal = quantity * unitPrice;
      setTotal(Math.round(calculatedTotal * 100) / 100);
    }
  }, [quantity, unitPrice, status]);

  useEffect(() => {
    if (status === "review") {
      setGrandTotal(Math.round((total + tax) * 100) / 100);
    }
  }, [total, tax, status]);

  // Handle Drag & Drop
  const [dragActive, setDragActive] = useState(false);
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const triggerCameraInput = () => {
    // If we're on mobile, this input is decorated with capture="environment"
    cameraInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleSelectedFile(e.target.files[0]);
    }
  };

  const handleSelectedFile = async (file: File) => {
    setError("");
    setStatus("compressing");
    setFileName(file.name);

    try {
      let base64 = "";
      const mime = file.type;
      
      if (mime.startsWith("image/")) {
        // Compress image first
        base64 = await compressImage(file);
      } else if (mime === "application/pdf") {
        // Just convert PDF to base64
        base64 = await fileToBase64(file);
      } else {
        throw new Error("Unsupported file type. Please upload an image or a PDF invoice.");
      }

      setFileBase64(base64);
      setFileMimeType(mime);
      
      // Proceed to extract
      extractInvoice(base64, mime);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to read or compress file.");
      setStatus("idle");
    }
  };

  const extractInvoice = async (base64Str: string, mime: string) => {
    setStatus("extracting");
    setError("");

    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          file: base64Str,
          mimeType: mime,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Server responded with status ${response.status}`);
      }

      const data = await response.json();
      
      // Map extracted data to states
      setShopName(data.shopName || "");
      setInvoiceNumber(data.invoiceNumber || "");
      setCustomerName(data.customerName || "");
      setDate(data.date || "");
      setTime(data.time || "");
      setGstNumber(data.gstNumber || "");
      setPaymentMethod(data.paymentMethod || "Cash");
      setProductName(data.productName || "");
      setBrand(data.brand || "");
      setQuantity(data.quantity || 1);
      setUnitPrice(data.unitPrice || 0);
      setTotal(data.total || 0);
      setTax(data.tax || 0);
      setGrandTotal(data.grandTotal || 0);
      setCategory(data.category || "Others");
      setConfidence(data.confidence || {});

      setStatus("review");
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to extract invoice data using Gemini AI.");
      setStatus("idle");
    }
  };

  // In-app Camera capture flow
  const startInAppCamera = async () => {
    setShowCameraModal(true);
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err: any) {
      console.error("Camera access failed", err);
      setCameraError("Could not access your camera. Please ensure permissions are granted or use file upload instead.");
    }
  };

  const stopInAppCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setShowCameraModal(false);
  };

  const captureSnapshot = () => {
    if (!videoRef.current) return;
    try {
      const video = videoRef.current;
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext("2d");
      
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
        
        setFileBase64(dataUrl);
        setFileMimeType("image/jpeg");
        setFileName("Captured_Invoice_" + Date.now() + ".jpg");
        
        stopInAppCamera();
        extractInvoice(dataUrl, "image/jpeg");
      }
    } catch (err) {
      console.error(err);
      setCameraError("Failed to capture picture. Please try again.");
    }
  };

  // Save Flow
  const handleSaveInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile) return;

    // Check duplicate
    const isDuplicate = detectDuplicateInvoice(
      { shopName, date, grandTotal },
      existingInvoices
    );

    if (isDuplicate && !showDuplicateWarning) {
      setShowDuplicateWarning(true);
      return;
    }

    setShowDuplicateWarning(false);
    saveToFirestore();
  };

  const saveToFirestore = async () => {
    if (!userProfile) return;
    setStatus("saving");
    setError("");

    try {
      const invoiceId = "inv-" + Math.random().toString(36).substring(2, 11);
      
      const invoiceData: Invoice = {
        id: invoiceId,
        workspaceId: userProfile.workspaceId,
        shopName: shopName.trim(),
        invoiceNumber: invoiceNumber.trim(),
        customerName: customerName.trim(),
        date: date.trim(),
        time: time.trim(),
        gstNumber: gstNumber.trim(),
        paymentMethod,
        productName: productName.trim(),
        brand: brand.trim(),
        quantity: Number(quantity) || 1,
        unitPrice: Number(unitPrice) || 0,
        total: Number(total) || 0,
        tax: Number(tax) || 0,
        grandTotal: Number(grandTotal) || 0,
        category,
        uploadedBy: userProfile.email,
        uploadedById: userProfile.id,
        createdAt: new Date(),
        imageUrl: fileBase64.startsWith("data:") ? fileBase64 : undefined, // store inline compressed base64 for simplicity & immediate view
        confidence,
        expenseType: "ai",
        notes: "",
      };

      await setDoc(doc(db, "invoices", invoiceId), invoiceData);

      // Create notification
      const notifyId = "notif-" + Math.random().toString(36).substring(2, 11);
      await setDoc(doc(db, "notifications", notifyId), {
        id: notifyId,
        workspaceId: userProfile.workspaceId,
        message: `${userProfile.name} uploaded a new invoice of ${shopName.trim()} worth ${formatCurrency(Number(grandTotal), workspaceCurrency)}.`,
        type: "upload",
        createdAt: new Date(),
        userEmail: userProfile.email,
        userName: userProfile.name
      });

      onUploadSuccess();
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to save the invoice to Firestore.");
      setStatus("review");
    }
  };

  // Helper component to display high confidence check or low confidence highlight
  const renderFieldInput = (
    label: string,
    id: string,
    value: any,
    onChange: (e: any) => void,
    type = "text",
    confidenceKey: string,
    placeholder = ""
  ) => {
    const isLowConfidence = confidence[confidenceKey] === false;
    
    return (
      <div className="relative group">
        <label htmlFor={id} className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
          {label}
        </label>
        <div className="relative">
          <input
            id={id}
            type={type}
            value={value}
            onChange={onChange}
            className={`appearance-none block w-full px-4 py-3 border rounded-2xl shadow-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm text-slate-800 transition ${
              isLowConfidence 
                ? "bg-amber-50/70 border-amber-300 focus:bg-white" 
                : "border-slate-200"
            }`}
            placeholder={placeholder}
          />
          {isLowConfidence && (
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-amber-500" title="Low extraction confidence. Review carefully.">
              <AlertTriangle className="w-4 h-4 animate-bounce" />
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-4xl mx-auto font-sans">
      
      {/* Title & Description */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-800 tracking-tight flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-emerald-500" />
          AI Invoice Extraction
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Upload any shop bill, digital receipt, invoice PDF or camera capture. Expense AI automatically extracts data!
        </p>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border-l-4 border-red-500 p-4 rounded-2xl text-sm text-red-700">
          {error}
        </div>
      )}

      {/* 1. IDLE STATE: CHOOSE UPLOAD TYPE */}
      {status === "idle" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Drag and Drop Zone */}
          <div
            id="drag-drop-zone"
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
            onClick={triggerFileInput}
            className={`border-2 border-dashed rounded-3xl p-8 text-center flex flex-col items-center justify-center cursor-pointer transition h-80 ${
              dragActive 
                ? "border-emerald-500 bg-emerald-50/50" 
                : "border-slate-200 hover:border-emerald-400 bg-white"
            }`}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/*,application/pdf"
              className="hidden"
            />
            <div className="bg-emerald-50 p-4 rounded-full text-emerald-600 mb-4 group-hover:scale-110 transition duration-300">
              <Upload className="w-8 h-8" />
            </div>
            <h3 className="text-sm font-bold text-slate-700">Upload Gallery or PDF</h3>
            <p className="text-xs text-slate-400 mt-2 max-w-xs">
              Drag and drop your invoice image or PDF file here, or <span className="text-emerald-600 font-bold">browse your files</span>.
            </p>
            <div className="mt-4 flex items-center gap-1.5 text-[10px] text-slate-400 bg-slate-50 px-3 py-1.5 rounded-full border border-slate-100">
              <FileImage className="w-3.5 h-3.5" />
              <span>JPG, PNG or PDF (Max 15MB)</span>
            </div>
          </div>

          {/* Quick Camera Capture Card */}
          <div className="bg-white rounded-3xl border border-slate-200/60 p-8 text-center flex flex-col items-center justify-center h-80">
            <div className="bg-blue-50 p-4 rounded-full text-blue-600 mb-4">
              <Camera className="w-8 h-8" />
            </div>
            <h3 className="text-sm font-bold text-slate-700">Capture Bill directly</h3>
            <p className="text-xs text-slate-400 mt-2 max-w-xs">
              Use your phone or webcam to snap a clear picture of the receipt paper directly.
            </p>
            
            <div className="mt-6 flex flex-col sm:flex-row gap-3 w-full max-w-xs justify-center">
              {/* Native mobile camera (if available) */}
              <input
                type="file"
                ref={cameraInputRef}
                onChange={handleFileChange}
                accept="image/*"
                capture="environment"
                className="hidden"
              />
              <button
                id="btn-upload-cam-native"
                onClick={triggerCameraInput}
                className="flex items-center justify-center space-x-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 px-4 rounded-2xl transition text-xs cursor-pointer w-full md:hidden"
              >
                <Camera className="w-4 h-4" />
                <span>Snap Camera</span>
              </button>

              {/* WebRTC In-App Camera (Desktop & Web iframe fallback) */}
              <button
                id="btn-upload-cam-inapp"
                onClick={startInAppCamera}
                className="flex items-center justify-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-5 rounded-2xl transition text-xs shadow-md shadow-blue-100 cursor-pointer w-full"
              >
                <Camera className="w-4 h-4" />
                <span>Open In-App Camera</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. COMPRESSING / CONVERTING STATE */}
      {status === "compressing" && (
        <div className="bg-white rounded-3xl border border-slate-100 p-12 text-center shadow-sm max-w-md mx-auto my-12">
          <div className="relative w-16 h-16 mx-auto mb-6">
            <div className="absolute inset-0 rounded-full border-4 border-slate-100"></div>
            <div className="absolute inset-0 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin"></div>
          </div>
          <h3 className="text-base font-bold text-slate-800">Compressing Image...</h3>
          <p className="text-slate-400 text-xs mt-2">
            Optimizing image dimensions & quality to ensure speedy AI extraction and storage safety.
          </p>
        </div>
      )}

      {/* 3. EXTRACTING STATE (AI PARSING) */}
      {status === "extracting" && (
        <div className="bg-white rounded-3xl border border-slate-100 p-12 text-center shadow-sm max-w-md mx-auto my-12">
          <div className="relative w-20 h-20 mx-auto mb-6 flex items-center justify-center">
            {/* Elegant glowing animation */}
            <div className="absolute inset-0 rounded-full bg-emerald-100 animate-ping opacity-25"></div>
            <div className="absolute inset-0 rounded-full border-4 border-emerald-50 border-t-emerald-600 border-r-emerald-600 animate-spin"></div>
            <Sparkles className="w-8 h-8 text-emerald-600 relative z-10" />
          </div>
          <h3 className="text-lg font-bold text-slate-800">Gemini Parsing Invoice</h3>
          <p className="text-emerald-600 text-xs font-semibold mt-3 animate-pulse">
            {loadingTip}
          </p>
          <p className="text-slate-400 text-xs mt-2">
            Please wait a moment while AI processes "{fileName}".
          </p>
        </div>
      )}

      {/* 4. REVIEW & EDITING STATE */}
      {status === "review" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Invoice image preview (Left) */}
          <div className="lg:col-span-5 bg-white p-4 rounded-3xl border border-slate-100 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Document Preview</h3>
            {fileBase64 ? (
              fileMimeType === "application/pdf" ? (
                <div className="flex flex-col items-center justify-center h-80 bg-slate-50 rounded-2xl border border-slate-100">
                  <FileText className="w-16 h-16 text-red-500" />
                  <span className="text-xs font-bold text-slate-700 mt-2">{fileName}</span>
                  <span className="text-[10px] text-slate-400 mt-1">PDF File Extracted Successfully</span>
                </div>
              ) : (
                <div className="relative overflow-hidden rounded-2xl border border-slate-100 bg-slate-50">
                  <img 
                    src={fileBase64} 
                    alt="Uploaded invoice" 
                    className="w-full max-h-96 object-contain block mx-auto"
                  />
                </div>
              )
            ) : (
              <div className="h-48 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 text-xs">No preview available</div>
            )}
            <div className="flex justify-between items-center bg-slate-50 p-3 rounded-2xl border border-slate-100">
              <span className="text-[10px] text-slate-500 truncate max-w-[200px] font-mono">{fileName}</span>
              <button
                onClick={() => setStatus("idle")}
                className="text-[10px] font-bold text-red-600 hover:text-red-700 transition flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3 h-3" /> Re-upload
              </button>
            </div>
          </div>

          {/* Form Fields (Right) */}
          <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
              <div>
                <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                  AI Extracted Details
                </h2>
                <p className="text-[10px] text-slate-400 mt-0.5">Edit any field if AI made a mistake. Highlighted fields need review.</p>
              </div>
            </div>

            <form onSubmit={handleSaveInvoice} className="space-y-5">
              
              {/* Shop & Invoice Number */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {renderFieldInput("Shop or Mall Name", "shop", shopName, (e) => setShopName(e.target.value), "text", "shopName", "Walmart, Target...")}
                {renderFieldInput("Invoice / Receipt #", "invoiceNum", invoiceNumber, (e) => setInvoiceNumber(e.target.value), "text", "invoiceNumber", "INV-12345...")}
              </div>

              {/* Date & Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {renderFieldInput("Invoice Date", "date", date, (e) => setDate(e.target.value), "date", "date")}
                {renderFieldInput("Invoice Time", "time", time, (e) => setTime(e.target.value), "time", "time")}
              </div>

              {/* Customer Name & GST */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {renderFieldInput("Customer Name", "customer", customerName, (e) => setCustomerName(e.target.value), "text", "customerName", "Name on receipt")}
                {renderFieldInput("GST / VAT Number", "gst", gstNumber, (e) => setGstNumber(e.target.value), "text", "gstNumber", "GST registration...")}
              </div>

              {/* Category & Payment Method */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="relative">
                  <label htmlFor="category" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    Expense Category
                  </label>
                  <select
                    id="category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="appearance-none block w-full px-4 py-3 border border-slate-200 rounded-2xl shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm text-slate-800 bg-white transition"
                  >
                    <option value="Grocery">Grocery</option>
                    <option value="Electronics">Electronics</option>
                    <option value="Medicine">Medicine</option>
                    <option value="Fashion">Fashion</option>
                    <option value="Stationery">Stationery</option>
                    <option value="Restaurant">Restaurant</option>
                    <option value="Household">Household</option>
                    <option value="Others">Others</option>
                  </select>
                </div>

                <div className="relative">
                  <label htmlFor="payment" className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
                    Payment Method
                  </label>
                  <select
                    id="payment"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="appearance-none block w-full px-4 py-3 border border-slate-200 rounded-2xl shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent text-sm text-slate-800 bg-white transition"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Credit Card">Credit Card</option>
                    <option value="Debit Card">Debit Card</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Others">Others</option>
                  </select>
                </div>
              </div>

              {/* Product Details Section */}
              <div className="pt-4 border-t border-slate-100">
                <span className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-4">Line Item Breakdown</span>
                
                {/* Product Name & Brand */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  {renderFieldInput("Product / Item Name", "product", productName, (e) => setProductName(e.target.value), "text", "productName", "e.g., Office Notebooks, Milk")}
                  {renderFieldInput("Brand / Company", "brand", brand, (e) => setBrand(e.target.value), "text", "brand", "e.g., Apple, Organic Valley")}
                </div>

                {/* Quantity & Unit Price */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
                  {renderFieldInput("Quantity", "quantity", quantity, (e) => setQuantity(Number(e.target.value)), "number", "quantity")}
                  {renderFieldInput("Unit Price ($)", "unitPrice", unitPrice, (e) => setUnitPrice(Number(e.target.value)), "number", "unitPrice")}
                  
                  <div className="relative">
                    <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Total ($)</label>
                    <div className="px-4 py-3 bg-slate-50 border border-slate-100 rounded-2xl text-sm font-bold text-slate-700">
                      ${total}
                    </div>
                  </div>
                </div>

                {/* Tax & Grand Total */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  {renderFieldInput("Tax ($)", "tax", tax, (e) => setTax(Number(e.target.value)), "number", "tax")}
                  
                  <div className="relative">
                    <label className="block text-xs font-bold text-emerald-600 uppercase tracking-wider mb-1">Grand Total ($)</label>
                    <div className="px-4 py-3 bg-emerald-50 border border-emerald-100 rounded-2xl text-sm font-extrabold text-emerald-800">
                      ${grandTotal}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => setStatus("idle")}
                  className="w-full sm:w-1/3 py-3 px-4 border border-slate-200 rounded-2xl text-sm font-semibold text-slate-700 bg-white hover:bg-slate-50 transition cursor-pointer"
                >
                  Discard
                </button>
                <button
                  id="btn-save-invoice"
                  type="submit"
                  className="w-full sm:w-2/3 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-2xl shadow-md shadow-emerald-100 transition cursor-pointer"
                >
                  Save Expense Log
                </button>
              </div>

            </form>
          </div>

        </div>
      )}

      {/* 5. SAVING STATE */}
      {status === "saving" && (
        <div className="bg-white rounded-3xl border border-slate-100 p-12 text-center shadow-sm max-w-md mx-auto my-12">
          <div className="relative w-16 h-16 mx-auto mb-6">
            <div className="absolute inset-0 rounded-full border-4 border-slate-100"></div>
            <div className="absolute inset-0 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin"></div>
          </div>
          <h3 className="text-base font-bold text-slate-800">Saving to Expense Database...</h3>
          <p className="text-slate-400 text-xs mt-2">
            Logging invoice details and notifying workspace members.
          </p>
        </div>
      )}

      {/* IN-APP CAMERA POPUP MODAL */}
      {showCameraModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 font-sans">
          <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-100 relative">
            <div className="p-4 bg-slate-50 border-b border-slate-100 flex justify-between items-center">
              <span className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Camera className="w-4 h-4 text-emerald-600" />
                In-App Camera Capture
              </span>
              <button
                onClick={stopInAppCamera}
                className="text-slate-400 hover:text-slate-600 transition p-1 rounded-full hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {cameraError ? (
                <div className="bg-red-50 text-red-700 p-4 rounded-2xl text-xs space-y-3">
                  <p>{cameraError}</p>
                  <button
                    onClick={startInAppCamera}
                    className="bg-red-100 hover:bg-red-200 text-red-800 font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry Camera Access
                  </button>
                </div>
              ) : (
                <div className="relative bg-black rounded-2xl aspect-video overflow-hidden border border-slate-200 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-2 left-2 bg-emerald-600 text-white font-bold text-[9px] px-2 py-0.5 rounded-full uppercase tracking-wider animate-pulse">
                    Live Stream
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-3 justify-end">
              <button
                onClick={stopInAppCamera}
                className="py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-xl text-xs border border-slate-200 transition cursor-pointer"
              >
                Cancel
              </button>
              {!cameraError && (
                <button
                  id="btn-capture-snapshot"
                  onClick={captureSnapshot}
                  className="py-2.5 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-md shadow-emerald-100 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-4 h-4" /> Take Picture
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DUPLICATE WARNING MODAL */}
      {showDuplicateWarning && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 font-sans">
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-100">
            <div className="p-6 text-center space-y-4">
              <div className="w-16 h-16 bg-amber-50 text-amber-500 rounded-full flex items-center justify-center mx-auto">
                <AlertTriangle className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-slate-800">Duplicate Bill Detected</h3>
                <p className="text-slate-400 text-xs">
                  An invoice from <b>{shopName}</b> on date <b>{date}</b> for <b>${grandTotal}</b> has already been saved in this workspace.
                </p>
              </div>
              <p className="text-xs text-amber-600 font-semibold bg-amber-50 py-2 px-3 rounded-xl">
                Saving this will log a duplicate record. Do you wish to continue?
              </p>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-3 justify-center">
              <button
                onClick={() => {
                  setShowDuplicateWarning(false);
                  setStatus("review");
                }}
                className="w-1/2 py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-xl text-xs border border-slate-200 transition cursor-pointer"
              >
                No, Discard
              </button>
              <button
                id="btn-force-save-duplicate"
                onClick={saveToFirestore}
                className="w-1/2 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition cursor-pointer"
              >
                Yes, Save Anyway
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
