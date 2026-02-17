import { useState, useEffect, useRef } from "react";
import { useCalibration } from "../hooks/useCalibration";
import {
  PlayIcon,
  StopIcon,
  TrashIcon,
  EyeIcon,
  ChevronDownIcon,
  CheckCircleIcon,
  SignalIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";

const DURATION_OPTIONS = [
  { label: "1 min", value: 1 },
  { label: "5 min", value: 5 },
  { label: "10 min", value: 10 },
  { label: "15 min", value: 15 },
  { label: "30 min", value: 30 },
];

const SENSOR_LABELS = {
  temperature_c: { label: "Temp", unit: "\u00b0C" },
  humidity_pct: { label: "Humidity", unit: "%" },
  pressure_hpa: { label: "Pressure", unit: "hPa" },
  eco2_ppm: { label: "eCO\u2082", unit: "ppm" },
  tvoc_ppb: { label: "TVOC", unit: "ppb" },
  pm25_ugm3: { label: "PM2.5", unit: "\u00b5g/m\u00b3" },
};

function formatOffset(val, decimals = 2) {
  if (val === null || val === undefined) return "0";
  const n = Number(val);
  const sign = n >= 0 ? "+" : "";
  return sign + n.toFixed(decimals);
}

function formatDuration(startedAt, stoppedAt) {
  const start = new Date(startedAt);
  const end = stoppedAt ? new Date(stoppedAt) : new Date();
  const diffMs = end - start;
  const mins = Math.floor(diffMs / 60000);
  const secs = Math.floor((diffMs % 60000) / 1000);
  return `${mins}m ${secs}s`;
}

export default function CalibrationPage() {
  const {
    activeSession,
    sessions,
    connectedNodes,
    liveNodes,
    loading,
    error,
    startSession,
    stopSession,
    getSession,
    deleteSession,
  } = useCalibration();

  const [duration, setDuration] = useState(5);
  const [customDuration, setCustomDuration] = useState("");
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [stopResult, setStopResult] = useState(null);
  const [viewSession, setViewSession] = useState(null);
  const [viewData, setViewData] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const timerRef = useRef(null);

  // Progress timer
  useEffect(() => {
    if (activeSession) {
      const startTime = new Date(activeSession.started_at).getTime();
      const update = () => {
        setElapsed(Math.floor((Date.now() - startTime) / 1000));
      };
      update();
      timerRef.current = setInterval(update, 1000);
      return () => clearInterval(timerRef.current);
    } else {
      setElapsed(0);
      clearInterval(timerRef.current);
    }
  }, [activeSession]);

  const totalSeconds = activeSession ? activeSession.duration_minutes * 60 : 0;
  const progressPct = totalSeconds > 0 ? Math.min(100, (elapsed / totalSeconds) * 100) : 0;

  const handleStart = async () => {
    setStarting(true);
    setStopResult(null);
    try {
      const dur = customDuration ? parseInt(customDuration, 10) : duration;
      await startSession(dur || 5);
    } catch (e) {
      // error set by hook
    } finally {
      setStarting(false);
    }
  };

  const handleStop = async () => {
    setStopping(true);
    try {
      const result = await stopSession();
      setStopResult(result);
    } catch (e) {
      // error set by hook
    } finally {
      setStopping(false);
    }
  };

  const handleView = async (session) => {
    setViewSession(session);
    try {
      const data = await getSession(session.id);
      setViewData(data);
    } catch (e) {
      setViewData(null);
    }
  };

  const handleDelete = async (id) => {
    await deleteSession(id);
    setDeleteConfirm(null);
    if (viewSession?.id === id) {
      setViewSession(null);
      setViewData(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">
      <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100 mb-6">Sensor Calibration</h2>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-sm rounded-lg px-4 py-3 mb-4 flex items-center gap-2">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
          {error}
        </div>
      )}

      {/* Session Controls */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-5 mb-6">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Session Controls</h3>

        {!activeSession ? (
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-xs text-gray-500 dark:text-gray-400 mb-1">Duration</label>
              <div className="flex gap-1.5">
                {DURATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => { setDuration(opt.value); setCustomDuration(""); }}
                    className={`px-3 py-1.5 text-sm rounded-md border transition-colors ${
                      duration === opt.value && !customDuration
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                <input
                  type="number"
                  min="1"
                  max="120"
                  placeholder="Custom"
                  value={customDuration}
                  onChange={(e) => setCustomDuration(e.target.value)}
                  className="w-20 px-2 py-1.5 text-sm rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                />
              </div>
            </div>

            <button
              onClick={handleStart}
              disabled={starting}
              className="flex items-center gap-1.5 bg-green-600 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-green-700 disabled:opacity-50 transition-colors"
            >
              <PlayIcon className="h-4 w-4" />
              {starting ? "Starting..." : "Start Calibration"}
            </button>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-sm font-medium text-green-600 dark:text-green-400">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                  </span>
                  Calibrating...
                </span>
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  {Math.floor(elapsed / 60)}m {elapsed % 60}s / {activeSession.duration_minutes}m
                </span>
              </div>
              <button
                onClick={handleStop}
                disabled={stopping}
                className="flex items-center gap-1.5 bg-red-600 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-red-700 disabled:opacity-50 transition-colors"
              >
                <StopIcon className="h-4 w-4" />
                {stopping ? "Stopping..." : "Stop Early"}
              </button>
            </div>

            {/* Progress bar */}
            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
              <div
                className="bg-blue-600 h-2.5 rounded-full transition-all duration-1000"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        <p className="text-xs text-gray-400 dark:text-gray-500 mt-3">
          Place all sensor nodes in the same location, set DIP switches to mode 11 (both ON), and start calibration.
        </p>
      </div>

      {/* Connected Nodes — always visible (liveNodes pre-session, connectedNodes during session) */}
      {(() => {
        const displayNodes = activeSession ? connectedNodes : liveNodes;
        return (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-5 mb-6">
            <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">
              Connected Nodes ({displayNodes.length})
            </h3>

            {displayNodes.length === 0 ? (
              <p className="text-sm text-gray-400 dark:text-gray-500">
                {activeSession
                  ? "Waiting for nodes to send calibration data..."
                  : "No nodes detected. Set DIP switches to mode 11 (both ON) to begin sending calibration data."}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {displayNodes.map((node) => {
                  const secondsAgo = Math.floor((Date.now() - new Date(node.last_seen).getTime()) / 1000);
                  const isRecent = secondsAgo < 30;

                  return (
                    <div
                      key={node.node_id}
                      className="border border-gray-200 dark:border-gray-600 rounded-lg p-3"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{node.name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 font-mono">{node.device_id}</p>
                        </div>
                        <span className={`flex items-center gap-1 text-xs ${isRecent ? "text-green-600 dark:text-green-400" : "text-yellow-600 dark:text-yellow-400"}`}>
                          <SignalIcon className="h-3.5 w-3.5" />
                          {isRecent ? "Active" : `${secondsAgo}s ago`}
                        </span>
                      </div>
                      {activeSession && (
                        <div className="grid grid-cols-3 gap-1 text-xs">
                          <div className="text-gray-500 dark:text-gray-400">
                            <span className="font-medium">{Number(node.avg_temp).toFixed(1)}</span> {SENSOR_LABELS.temperature_c.unit}
                          </div>
                          <div className="text-gray-500 dark:text-gray-400">
                            <span className="font-medium">{Number(node.avg_humidity).toFixed(1)}</span> {SENSOR_LABELS.humidity_pct.unit}
                          </div>
                          <div className="text-gray-500 dark:text-gray-400">
                            <span className="font-medium">{Number(node.avg_pm25).toFixed(1)}</span> {SENSOR_LABELS.pm25_ugm3.unit}
                          </div>
                        </div>
                      )}
                      <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                        {node.sample_count} {node.sample_count === 1 ? "sample" : "samples"}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Stop Result / Offsets */}
      {stopResult && stopResult.offsets && stopResult.offsets.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-green-200 dark:border-green-700 p-5 mb-6">
          <div className="flex items-center gap-2 mb-3">
            <CheckCircleIcon className="h-5 w-5 text-green-600 dark:text-green-400" />
            <h3 className="text-sm font-semibold text-green-700 dark:text-green-300">Calibration Complete</h3>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
            Offsets have been computed and applied to the following nodes:
          </p>
          <OffsetsTable offsets={stopResult.offsets} />
        </div>
      )}

      {/* Calibration History */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-5">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Calibration History</h3>

        {sessions.length === 0 ? (
          <p className="text-sm text-gray-400 dark:text-gray-500">No calibration sessions yet.</p>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => (
              <div key={s.id}>
                <div className="flex items-center justify-between py-2 px-3 rounded-md border border-gray-100 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <div className="flex items-center gap-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      s.status === "completed"
                        ? "bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300"
                        : s.status === "active"
                          ? "bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300"
                          : "bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400"
                    }`}>
                      {s.status}
                    </span>
                    <div>
                      <p className="text-sm text-gray-900 dark:text-gray-100">
                        {new Date(s.started_at).toLocaleString()}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Duration: {s.duration_minutes}m | Nodes: {s.node_count ?? 0}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {s.status === "completed" && (
                      <button
                        onClick={() => handleView(s)}
                        className="flex items-center gap-1 text-sm text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300"
                      >
                        <EyeIcon className="h-4 w-4" />
                        View
                      </button>
                    )}
                    {deleteConfirm === s.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleDelete(s.id)}
                          className="text-xs text-white bg-red-600 rounded px-2 py-0.5 hover:bg-red-700"
                        >
                          Yes
                        </button>
                        <button
                          onClick={() => setDeleteConfirm(null)}
                          className="text-xs text-gray-600 dark:text-gray-400 border border-gray-300 dark:border-gray-600 rounded px-2 py-0.5 hover:bg-gray-100 dark:hover:bg-gray-700"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setDeleteConfirm(s.id)}
                        className="flex items-center gap-1 text-sm text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline view */}
                {viewSession?.id === s.id && viewData && (
                  <div className="mt-2 ml-4 mb-2">
                    <OffsetsTable
                      offsets={viewData.calibrations.map((c) => ({
                        node_id: c.node_id,
                        node_name: c.node_name,
                        device_id: c.device_id,
                        sample_count: c.sample_count,
                        offsets: {
                          temperature_c: c.temperature_c_offset,
                          humidity_pct: c.humidity_pct_offset,
                          pressure_hpa: c.pressure_hpa_offset,
                          eco2_ppm: c.eco2_ppm_offset,
                          tvoc_ppb: c.tvoc_ppb_offset,
                          pm25_ugm3: c.pm25_ugm3_offset,
                        },
                      }))}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function OffsetsTable({ offsets }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-600">
            <th className="pb-2 pr-3 font-medium">Node</th>
            <th className="pb-2 px-2 font-medium text-right">Temp</th>
            <th className="pb-2 px-2 font-medium text-right">Humidity</th>
            <th className="pb-2 px-2 font-medium text-right">Pressure</th>
            <th className="pb-2 px-2 font-medium text-right">eCO2</th>
            <th className="pb-2 px-2 font-medium text-right">TVOC</th>
            <th className="pb-2 px-2 font-medium text-right">PM2.5</th>
            <th className="pb-2 pl-2 font-medium text-right">Samples</th>
          </tr>
        </thead>
        <tbody>
          {offsets.map((o) => (
            <tr key={o.node_id} className="border-b border-gray-100 dark:border-gray-700">
              <td className="py-1.5 pr-3 text-gray-900 dark:text-gray-100 font-medium">
                {o.node_name || `Node ${o.node_id}`}
              </td>
              <td className="py-1.5 px-2 text-right font-mono text-gray-600 dark:text-gray-300">
                {formatOffset(o.offsets.temperature_c)}\u00b0C
              </td>
              <td className="py-1.5 px-2 text-right font-mono text-gray-600 dark:text-gray-300">
                {formatOffset(o.offsets.humidity_pct)}%
              </td>
              <td className="py-1.5 px-2 text-right font-mono text-gray-600 dark:text-gray-300">
                {formatOffset(o.offsets.pressure_hpa)}
              </td>
              <td className="py-1.5 px-2 text-right font-mono text-gray-600 dark:text-gray-300">
                {formatOffset(o.offsets.eco2_ppm, 0)}
              </td>
              <td className="py-1.5 px-2 text-right font-mono text-gray-600 dark:text-gray-300">
                {formatOffset(o.offsets.tvoc_ppb, 0)}
              </td>
              <td className="py-1.5 px-2 text-right font-mono text-gray-600 dark:text-gray-300">
                {formatOffset(o.offsets.pm25_ugm3)}
              </td>
              <td className="py-1.5 pl-2 text-right text-gray-500 dark:text-gray-400">
                {o.sample_count}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
