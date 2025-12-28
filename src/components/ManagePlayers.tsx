import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Users, UserPlus, Menu, X } from "lucide-react";
import { supabase } from "../supabase"; // ✅ make sure path is correct

interface ManagePlayersProps {
  userEmail: string;
  onLogout: () => void;
  onNavigate?: (page: string) => void;
}

// Adjust if your bucket name is different
const BUCKET = (import.meta as any).env?.VITE_PLAYER_DOCS_BUCKET || "player-docs";

type PlayerRow = {
  id?: string;
  sr_no?: number | null;
  registration_no?: string | null;

  name?: string | null;
  father_name?: string | null;
  mother_name?: string | null;
  date_of_birth?: string | null;

  gender?: string | null;
  aadhar_no?: string | null;
  marital_status?: string | null;

  email?: string | null;
  phone_no?: string | null;
  whatsapp_no?: string | null;

  t_shirt_size?: string | null;

  profile_pic_path?: string | null;
};

function formatDOB(v?: string | null) {
  if (!v) return "-";
  // if stored as YYYY-MM-DD
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function ManagePlayers({ userEmail, onLogout, onNavigate }: ManagePlayersProps) {
  const [entriesCount, setEntriesCount] = useState(10);
  const [searchTerm, setSearchTerm] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [manageRegDropdownOpen, setManageRegDropdownOpen] = useState(true);
  const [stateReportsDropdownOpen, setStateReportsDropdownOpen] = useState(false);

  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // ✅ Fetch players from Supabase
  useEffect(() => {
    let cancelled = false;

    const fetchPlayers = async () => {
      setLoading(true);
      setErrMsg(null);

      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        setLoading(false);
        setErrMsg("Auth session missing. Please logout and login again.");
        return;
      }

      const { data, error } = await supabase
        .from("players")
        .select(
          `
          id,
          sr_no,
          registration_no,
          name,
          father_name,
          mother_name,
          date_of_birth,
          gender,
          aadhar_no,
          marital_status,
          email,
          phone_no,
          whatsapp_no,
          profile_pic_path
        `
        )
        .order("sr_no", { ascending: true });

      if (cancelled) return;

      if (error) {
        setErrMsg(error.message);
        setPlayers([]);
      } else {
        setPlayers((data as PlayerRow[]) || []);
      }

      setLoading(false);
    };

    fetchPlayers();

    return () => {
      cancelled = true;
    };
  }, []);

  // ✅ Search + entries
  const filteredPlayers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return players;

    return players.filter((p) => {
      const hay = [
        p.registration_no,
        p.name,
        p.father_name,
        p.mother_name,
        p.gender,
        p.aadhar_no,
        p.email,
        p.phone_no,
        p.whatsapp_no,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return hay.includes(q);
    });
  }, [players, searchTerm]);

  const visiblePlayers = useMemo(() => {
    return filteredPlayers.slice(0, entriesCount);
  }, [filteredPlayers, entriesCount]);

  // ✅ Stats
  const stats = useMemo(() => {
    const total = filteredPlayers.length;
    const boys = filteredPlayers.filter((p) => (p.gender || "").toUpperCase() === "MALE").length;
    const girls = filteredPlayers.filter((p) => (p.gender || "").toUpperCase() === "FEMALE").length;
    return { total, boys, girls };
  }, [filteredPlayers]);

  // ✅ Storage public URL (works only if bucket is public or you use signed urls)
  const getProfileUrl = (path?: string | null) => {
    if (!path) return "";
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
    return data.publicUrl || "";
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
              onNavigate?.("dashboard");
            }}
            className="flex items-center gap-3 px-6 py-3 text-gray-300 hover:bg-gray-800 transition-colors"
          >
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
                className="block px-6 py-3 pl-14 bg-blue-700 text-white"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate?.("players");
                }}
              >
                Players
              </a>
              <a
                href="#"
                className="block px-6 py-3 pl-14 text-gray-300 hover:bg-gray-800 transition-colors"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate?.("registrations");
                }}
              >
                Players Registration
              </a>
            </div>
          )}

          <div
            className="flex items-center gap-3 px-6 py-3 text-gray-300 hover:bg-gray-800 transition-colors cursor-pointer"
            onClick={() => setStateReportsDropdownOpen(!stateReportsDropdownOpen)}
          >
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
                  onNavigate?.("summary-sheet");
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
        {/* Header */}
        <div className="bg-white shadow-sm border-b border-gray-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-gray-800">Manage Players</h1>
            <nav className="text-sm text-gray-500">
              <a
                href="#"
                className="text-blue-600 hover:underline"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate?.("dashboard");
                }}
              >
                Dashboard
              </a>
              <span className="mx-2">/</span>
              <span>Manage Players</span>
            </nav>
          </div>
        </div>

        {/* Content */}
        <div className="p-6">
          {/* Add Player Button and Stats */}
          <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
            <button
              onClick={() => onNavigate?.("add-player")}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded transition-colors"
            >
              Add Player
            </button>
            <div className="bg-green-600 text-white px-6 py-2 rounded">
              <span className="mr-4">Total Players: {stats.total}</span>
              <span className="mr-4">Boys: {stats.boys}</span>
              <span>Girls: {stats.girls}</span>
            </div>
          </div>

          {/* Errors */}
          {errMsg && (
            <div className="mb-4 p-3 rounded border border-red-300 bg-red-50 text-red-700">
              {errMsg}
            </div>
          )}

          {/* Table Section */}
          <div className="bg-white rounded-lg shadow">
            <div className="p-4 border-b border-gray-200 flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-2">
                <span className="text-gray-700 text-sm">Show</span>
                <select
                  value={entriesCount}
                  onChange={(e) => setEntriesCount(Number(e.target.value))}
                  className="border border-gray-300 rounded px-3 py-1 text-sm focus:outline-none focus:border-blue-500"
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
                <span className="text-gray-700 text-sm">entries</span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-gray-700 text-sm">Search:</span>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="border border-gray-300 rounded px-3 py-1 text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Sr No</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Profile Pic</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Registration No</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Name</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Father Name</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Mother Name</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Date of Birth</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Gender</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Aadhar No</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Marital Status</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Email</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Phone No</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">Whatsapp No</th>
                    <th className="px-4 py-3 text-left text-xs text-gray-700 uppercase">T-Shirt Size</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={14} className="px-6 py-8 text-center text-gray-500">
                        Loading players...
                      </td>
                    </tr>
                  ) : visiblePlayers.length === 0 ? (
                    <tr>
                      <td colSpan={14} className="px-6 py-8 text-center text-gray-500">
                        No players found
                      </td>
                    </tr>
                  ) : (
                    visiblePlayers.map((p, idx) => (
                      <tr key={p.id ?? `${p.registration_no}-${idx}`} className="border-b border-gray-100">
                        <td className="px-4 py-3 text-sm">{p.sr_no ?? idx + 1}</td>
                        <td className="px-4 py-3 text-sm">
                          {p.profile_pic_path ? (
                            <img
                              src={getProfileUrl(p.profile_pic_path)}
                              alt="profile"
                              className="w-10 h-10 rounded object-cover border"
                              onError={(e) => {
                                (e.target as HTMLImageElement).style.display = "none";
                              }}
                            />
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm">{p.registration_no ?? "-"}</td>
                        <td className="px-4 py-3 text-sm">{p.name ?? "-"}</td>
                        <td className="px-4 py-3 text-sm">{p.father_name ?? "-"}</td>
                        <td className="px-4 py-3 text-sm">{p.mother_name ?? "-"}</td>
                        <td className="px-4 py-3 text-sm">{formatDOB(p.date_of_birth)}</td>
                        <td className="px-4 py-3 text-sm">{p.gender ?? "-"}</td>
                        <td className="px-4 py-3 text-sm">{p.aadhar_no ?? "-"}</td>
                        <td className="px-4 py-3 text-sm">{p.marital_status ?? "-"}</td>
                        <td className="px-4 py-3 text-sm">{p.email ?? "-"}</td>
                        <td className="px-4 py-3 text-sm">{p.phone_no ?? "-"}</td>
                        <td className="px-4 py-3 text-sm">{p.whatsapp_no ?? "-"}</td>
                        <td className="px-4 py-3 text-sm">{p.t_shirt_size ?? "-"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-4 border-t border-gray-200 flex items-center justify-between flex-wrap gap-4">
              <div className="text-sm text-gray-600">
                Showing {visiblePlayers.length === 0 ? 0 : 1} to {visiblePlayers.length} of{" "}
                {filteredPlayers.length} entries
              </div>
              {/* (Pagination not implemented yet) */}
              <div className="flex gap-2">
                <button
                  disabled
                  className="px-3 py-1 border border-gray-300 rounded text-sm text-gray-400 cursor-not-allowed"
                >
                  Previous
                </button>
                <button className="px-3 py-1 bg-blue-600 text-white rounded text-sm">1</button>
                <button
                  disabled
                  className="px-3 py-1 border border-gray-300 rounded text-sm text-gray-400 cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          </div>

          <div className="text-center text-xs text-gray-500 mt-6">
            © 2020 Gatka Federation of India All Right Reserved. Design and Developed By YBITechnologies
          </div>
        </div>
      </div>
    </div>
  );
}
