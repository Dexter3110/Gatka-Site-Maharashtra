import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Users, UserPlus, Menu, X } from "lucide-react";
import { supabase } from "../supabase"; // <-- make sure this path matches your project

interface AddPlayerProps {
  userEmail: string; // e.g. "pune.dist@gatka.com" or "mumbai.mnc@gatka.com"
  onLogout: () => void;
  onNavigate?: (page: string) => void; // you already use this
}

type UnitType = "district" | "mnc" | "admin" | "unknown";

function normalizePlace(input: string) {
  return input
    .replace(/[_-]+/g, " ")
    .replace(/\.+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function getUnitFromUserEmail(
  userEmail: string
): { unitType: UnitType; displayLabel: string } {
  const local = (userEmail || "").split("@")[0]?.trim() || "";
  const normalized = local.toLowerCase();
  const parts = normalized.split(/[._-]+/).filter(Boolean);

  if (parts.includes("admin")) {
    return { unitType: "admin", displayLabel: "ADMIN" };
  }

  if (parts.length >= 2) {
    const last = parts[parts.length - 1]; // dist / mnc
    const namePart = parts.slice(0, -1).join(".");
    const place = normalizePlace(namePart);

    if (last === "dist" || last === "district") {
      return { unitType: "district", displayLabel: `${place.toUpperCase()} DISTRICT` };
    }
    if (last === "mnc") {
      return { unitType: "mnc", displayLabel: `${place.toUpperCase()} MNC` };
    }
  }

  const place = normalizePlace(parts.join("."));
  return { unitType: "unknown", displayLabel: place ? place.toUpperCase() : "" };
}

// helper: safe uuid for filenames
function uid() {
  // browser modern
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c: any = globalThis.crypto;
  return c?.randomUUID ? c.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

const MAX_FILE_SIZE_BYTES = 500 * 1024; // 500KB
const BUCKET = "player-docs"; // create this bucket in Supabase Storage

export function AddPlayer({ userEmail, onLogout, onNavigate }: AddPlayerProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [manageRegDropdownOpen, setManageRegDropdownOpen] = useState(true);
  const [stateReportsDropdownOpen, setStateReportsDropdownOpen] = useState(false);

  const unitInfo = useMemo(() => getUnitFromUserEmail(userEmail), [userEmail]);

  const [formData, setFormData] = useState({
    name: "",
    fatherName: "",
    motherName: "",
    dateOfBirth: "",

    // IMPORTANT: these must match DB enums (UPPERCASE)
    gender: "" as "" | "MALE" | "FEMALE" | "OTHER",
    maritalStatus: "" as "" | "SINGLE" | "MARRIED" | "DIVORCED" | "WIDOWED" | "SEPARATED",

    aadharNo: "",
    email: "",
    phoneNo: "",
    whatsappNo: "",

    // UI-only (not stored in players table unless you add the column)
    tShirtSize: "",
    districtOrMnc: "",
    address: "",
  });

  const [files, setFiles] = useState({
    passportPhoto: null as File | null,
    aadharFront: null as File | null,
    aadharBack: null as File | null,
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setFormData((prev) => ({
      ...prev,
      districtOrMnc: unitInfo.displayLabel || prev.districtOrMnc,
    }));
  }, [unitInfo.displayLabel]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "passportPhoto" | "aadharFront" | "aadharBack"
  ) => {
    if (e.target.files && e.target.files[0]) {
      setFiles((prev) => ({ ...prev, [field]: e.target.files![0] }));
    }
  };

  async function uploadFile(userId: string, file: File, prefix: string) {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new Error(`${prefix} file is larger than 500 KB. Please upload smaller image.`);
    }

    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const path = `players/${userId}/${prefix}-${uid()}.${ext}`;

    const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
      upsert: false,
      contentType: file.type || undefined,
    });

    if (error) throw error;
    return path; // store this path in DB
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      setSubmitting(true);

      // must be logged in (RLS depends on auth)
      const {
        data: { user },
        error: userErr,
      } = await supabase.auth.getUser();
      if (userErr) throw userErr;
      if (!user) throw new Error("You are not logged in. Please login again.");

      // required files
      if (!files.passportPhoto || !files.aadharFront || !files.aadharBack) {
        throw new Error("Please upload Passport photo + Aadhaar front + Aadhaar back.");
      }

      // Upload to storage
      const profilePicPath = await uploadFile(user.id, files.passportPhoto, "profile");
      const aadharFrontPath = await uploadFile(user.id, files.aadharFront, "aadhar-front");
      const aadharBackPath = await uploadFile(user.id, files.aadharBack, "aadhar-back");

      // Insert into players table
      // NOTE: Do NOT send type/region_code/registered_by/registration_no/sr_no
      // Trigger fills those.
      const { error: insertErr } = await supabase.from("players").insert([
        {
          name: formData.name,
          father_name: formData.fatherName,
          mother_name: formData.motherName,
          date_of_birth: formData.dateOfBirth, // YYYY-MM-DD from <input type="date" />
          gender: formData.gender,
          marital_status: formData.maritalStatus,

          aadhar_no: formData.aadharNo,
          email: formData.email,
          phone_no: formData.phoneNo,
          whatsapp_no: formData.whatsappNo ? formData.whatsappNo : null,

          address: formData.address,

          profile_pic_path: profilePicPath,
          aadhar_front_path: aadharFrontPath,
          aadhar_back_path: aadharBackPath,
        },
      ]);

      if (insertErr) throw insertErr;

      setSuccessMsg("Player added successfully!");

      // Navigate to Manage Players page after a short delay so user can see the success message
      setTimeout(() => onNavigate?.("players"), 800);
    } catch (err: any) {
      setErrorMsg(err?.message || "Something went wrong");
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Mobile menu button */}
      <button
        onClick={() => setSidebarOpen(!sidebarOpen)}
        className="lg:hidden fixed top-4 left-4 z-50 bg-gray-800 text-white p-2 rounded"
      >
        {sidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {/* Sidebar */}
      <div
        className={`fixed top-0 left-0 h-full bg-gray-900 text-white w-64 transform transition-transform duration-300 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0 z-40`}
      >
        <div className="p-6 border-b border-gray-700">
          <h2 className="text-gray-400 text-sm">Gatka Federation of Maharashtra</h2>
        </div>

        <div className="p-4 border-b border-gray-700">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-gray-700 rounded-full flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <span className="text-sm">{userEmail}</span>
          </div>
        </div>

        <nav className="mt-4">
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              onNavigate && onNavigate("dashboard");
            }}
            className="flex items-center gap-3 px-6 py-3 text-gray-300 hover:bg-gray-800 transition-colors"
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
            </svg>
            Dashboard
          </a>

          <div
            className="flex items-center gap-3 px-6 py-3 bg-blue-600 text-white cursor-pointer"
            onClick={() => setManageRegDropdownOpen(!manageRegDropdownOpen)}
          >
            <UserPlus className="w-5 h-5" />
            Manage Registrations
            {manageRegDropdownOpen ? (
              <ChevronUp className="w-4 h-4 ml-auto" />
            ) : (
              <ChevronDown className="w-4 h-4 ml-auto" />
            )}
          </div>

          {manageRegDropdownOpen && (
            <div className="bg-gray-800">
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate && onNavigate("players");
                }}
                className="block px-6 py-3 pl-14 text-gray-300 hover:bg-gray-800 transition-colors"
              >
                Players
              </a>
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate && onNavigate("registrations");
                }}
                className="block px-6 py-3 pl-14 text-gray-300 hover:bg-gray-800 transition-colors"
              >
                Players Registration
              </a>
            </div>
          )}

          <div
            className="flex items-center gap-3 px-6 py-3 text-gray-300 hover:bg-gray-800 transition-colors cursor-pointer"
            onClick={() => setStateReportsDropdownOpen(!stateReportsDropdownOpen)}
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path d="M9 2a1 1 0 000 2h2a1 1 0 100-2H9z" />
              <path
                fillRule="evenodd"
                d="M4 5a2 2 0 012-2 3 3 0 003 3h2a3 3 0 003-3 2 2 0 012 2v11a2 2 0 01-2 2H6a2 2 0 01-2-2V5zm3 4a1 1 0 000 2h6a1 1 0 100-2H7zm0 4a1 1 0 000 2h6a1 1 0 100-2H7z"
                clipRule="evenodd"
              />
            </svg>
            State Reports
            {stateReportsDropdownOpen ? (
              <ChevronUp className="w-4 h-4 ml-auto" />
            ) : (
              <ChevronDown className="w-4 h-4 ml-auto" />
            )}
          </div>

          {stateReportsDropdownOpen && (
            <div className="bg-gray-800">
              <a
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate && onNavigate("summary-sheet");
                }}
                className="block px-6 py-3 pl-14 text-gray-300 hover:bg-gray-800 transition-colors"
              >
                Summary Sheet Print
              </a>
            </div>
          )}
        </nav>

        <div className="absolute bottom-4 left-0 right-0 px-6">
          <button
            onClick={onLogout}
            className="w-full bg-red-600 hover:bg-red-700 text-white py-2 px-4 rounded transition-colors"
          >
            Logout
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="lg:ml-64 min-h-screen">
        <div className="bg-white shadow-sm border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-gray-800">Add Player</h1>
            <nav className="text-sm text-gray-500">
              <a
                href="#"
                className="text-blue-600 hover:underline"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate && onNavigate("dashboard");
                }}
              >
                Home
              </a>
              <span className="mx-2">/</span>
              <span>Manage Registrations</span>
              <span className="mx-2">/</span>
              <span>Add Player</span>
            </nav>
          </div>
        </div>

        <div className="p-6">
          <div className="bg-white rounded-lg shadow">
            <div className="bg-blue-600 text-white px-6 py-3 rounded-t-lg">
              <h2>Add Player</h2>
            </div>

            <form onSubmit={handleSubmit} className="p-6">
              {/* status messages */}
              {errorMsg && (
                <div className="mb-4 p-3 rounded border border-red-300 bg-red-50 text-red-700">
                  {errorMsg}
                </div>
              )}
              {successMsg && (
                <div className="mb-4 p-3 rounded border border-green-300 bg-green-50 text-green-700">
                  {successMsg}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Enter Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    placeholder="ENTER NAME"
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Enter Father Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="fatherName"
                    value={formData.fatherName}
                    onChange={handleInputChange}
                    placeholder="ENTER FATHER NAME"
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Enter Mother Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="motherName"
                    value={formData.motherName}
                    onChange={handleInputChange}
                    placeholder="ENTER MOTHER NAME"
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Date of Birth <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    name="dateOfBirth"
                    value={formData.dateOfBirth}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Gender <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="gender"
                    value={formData.gender}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  >
                    <option value="">Select Gender</option>
                    <option value="MALE">Male</option>
                    <option value="FEMALE">Female</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Aadhar No <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="aadharNo"
                    value={formData.aadharNo}
                    onChange={handleInputChange}
                    placeholder="Enter Aadhar No"
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Marital Status <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="maritalStatus"
                    value={formData.maritalStatus}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  >
                    <option value="">Select Marital Status</option>
                    <option value="SINGLE">Single</option>
                    <option value="MARRIED">Married</option>
                    <option value="DIVORCED">Divorced</option>
                    <option value="WIDOWED">Widowed</option>
                    <option value="SEPARATED">Separated</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Enter Email address <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    placeholder="Enter Email address"
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Enter Phone No <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    name="phoneNo"
                    value={formData.phoneNo}
                    onChange={handleInputChange}
                    placeholder="Enter Phone No"
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm text-gray-700 mb-2">Whatsapp No</label>
                  <input
                    type="tel"
                    name="whatsappNo"
                    value={formData.whatsappNo}
                    onChange={handleInputChange}
                    placeholder="Enter Whatsapp No"
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* UI-only unless you add the column */}
                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    T-Shirt Size <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="tShirtSize"
                    value={formData.tShirtSize}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  >
                    <option value="">Select T-Shirt Size</option>
                    <option value="XS">XS</option>
                    <option value="S">S</option>
                    <option value="M">M</option>
                    <option value="L">L</option>
                    <option value="XL">XL</option>
                    <option value="XXL">XXL</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    District / MNC <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="districtOrMnc"
                    value={formData.districtOrMnc}
                    readOnly
                    placeholder="Auto-filled"
                    className="w-full border border-gray-300 rounded px-3 py-2 bg-gray-100 text-gray-700 focus:outline-none"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Logged in as: {unitInfo.unitType.toUpperCase()} ({userEmail})
                  </p>
                </div>
              </div>

              <div className="mb-6">
                <label className="block text-sm text-gray-700 mb-2">
                  Enter Address <span className="text-red-500">*</span>
                </label>
                <textarea
                  name="address"
                  value={formData.address}
                  onChange={handleInputChange}
                  placeholder="Enter Address"
                  rows={3}
                  className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Upload Passport Size Photo <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(e) => handleFileChange(e, "passportPhoto")}
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  />
                  <p className="text-xs text-red-500 mt-1">
                    Note:- .JPEG,.JPG,.PNG FILES ONLY . MAX IMAGE SIZE SHOULD BE LESS THAN 500 KB
                  </p>
                </div>

                <div>
                  <label className="block text-sm text-gray-700 mb-2">
                    Upload Aadhar Card Photo (Front) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(e) => handleFileChange(e, "aadharFront")}
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  />
                  <p className="text-xs text-red-500 mt-1">
                    Note:- .JPEG,.JPG,.PNG FILES ONLY . MAX IMAGE SIZE SHOULD BE LESS THAN 500 KB
                  </p>
                </div>
              </div>

              <div className="mb-6">
                <div className="md:w-1/2 md:pr-3">
                  <label className="block text-sm text-gray-700 mb-2">
                    Upload Aadhar Card Photo (Back) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(e) => handleFileChange(e, "aadharBack")}
                    className="w-full border border-gray-300 rounded px-3 py-2 focus:outline-none focus:border-blue-500"
                    required
                  />
                  <p className="text-xs text-red-500 mt-1">
                    Note:- .JPEG,.JPG,.PNG FILES ONLY . MAX IMAGE SIZE SHOULD BE LESS THAN 500 KB
                  </p>
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`${
                    submitting ? "bg-blue-400" : "bg-blue-600 hover:bg-blue-700"
                  } text-white px-6 py-2 rounded transition-colors`}
                >
                  {submitting ? "Saving..." : "Submit"}
                </button>
              </div>
            </form>
          </div>

          <div className="text-center text-xs text-gray-500 mt-6">
            © 2020 Gatka Federation of India All Right Reserved. Design and Developed By YBITechnologies
          </div>
        </div>
      </div>
    </div>
  );
}
