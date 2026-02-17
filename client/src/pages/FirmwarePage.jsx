import { useState, useRef } from "react";
import { useFirmware } from "../hooks/useFirmware";
import { useNodes } from "../hooks/useNodes";

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function formatDate(ts) {
  return new Date(ts).toLocaleString();
}

export default function FirmwarePage() {
  const { versions, targets, nodeVersions, loading, error, upload, activate, remove, removeTarget } = useFirmware();
  const { nodes } = useNodes();
  const [version, setVersion] = useState("");
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState(null);
  const fileRef = useRef(null);

  // Activation modal state
  const [activateModal, setActivateModal] = useState(null); // firmware id or null
  const [selectedNodes, setSelectedNodes] = useState([]);

  const handleUpload = async (e) => {
    e.preventDefault();
    const file = fileRef.current?.files[0];
    if (!file || !version.trim()) return;

    setUploading(true);
    setProgress(0);
    setUploadError(null);

    try {
      await upload(file, version.trim(), notes.trim(), setProgress);
      setVersion("");
      setNotes("");
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const openActivateModal = (id) => {
    setActivateModal(id);
    setSelectedNodes([]);
  };

  const handleActivateAll = async () => {
    try {
      await activate(activateModal, "all");
      setActivateModal(null);
    } catch (err) {
      alert("Failed to activate: " + err.message);
    }
  };

  const handleActivateSelected = async () => {
    if (selectedNodes.length === 0) return;
    try {
      await activate(activateModal, "selected", selectedNodes);
      setActivateModal(null);
    } catch (err) {
      alert("Failed to activate: " + err.message);
    }
  };

  const toggleNode = (deviceId) => {
    setSelectedNodes((prev) =>
      prev.includes(deviceId) ? prev.filter((d) => d !== deviceId) : [...prev, deviceId]
    );
  };

  const handleDelete = async (id, ver) => {
    if (!confirm(`Delete firmware version ${ver}?`)) return;
    try {
      await remove(id);
    } catch (err) {
      alert("Failed to delete: " + err.message);
    }
  };

  const handleClearTarget = async (deviceId) => {
    try {
      await removeTarget(deviceId);
    } catch (err) {
      alert("Failed to clear target: " + err.message);
    }
  };

  const activateModalFw = activateModal ? versions.find((v) => v.id === activateModal) : null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Firmware Management</h1>

      {/* Upload Section */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">Upload Firmware</h2>
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Firmware File (.bin)
              </label>
              <input
                ref={fileRef}
                type="file"
                accept=".bin,.ino.bin"
                required
                className="block w-full text-sm text-gray-700 dark:text-gray-300 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 dark:file:bg-blue-900/50 dark:file:text-blue-300 hover:file:bg-blue-100 dark:hover:file:bg-blue-900"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Version
              </label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="e.g. 1.0.0"
                required
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Notes (optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="What changed in this version..."
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {uploadError && (
            <p className="text-sm text-red-600 dark:text-red-400">{uploadError}</p>
          )}

          {uploading && (
            <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
              <div
                className="bg-blue-600 h-2 rounded-full transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={uploading}
            className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {uploading ? `Uploading... ${progress}%` : "Upload"}
          </button>
        </form>
      </div>

      {/* Versions Table */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Firmware Versions</h2>
        </div>

        {loading ? (
          <div className="p-6 text-center text-gray-500 dark:text-gray-400">Loading...</div>
        ) : error ? (
          <div className="p-6 text-center text-red-600 dark:text-red-400">{error}</div>
        ) : versions.length === 0 ? (
          <div className="p-6 text-center text-gray-500 dark:text-gray-400">No firmware versions uploaded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-900/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Version</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Filename</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Size</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Notes</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Uploaded</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {versions.map((fw) => (
                  <tr key={fw.id} className={fw.is_active ? "bg-green-50 dark:bg-green-900/20" : ""}>
                    <td className="px-6 py-4 text-sm font-medium text-gray-900 dark:text-gray-100">{fw.version}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400 font-mono truncate max-w-[200px]">{fw.filename}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{formatBytes(fw.filesize)}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400 max-w-[200px] truncate">{fw.notes || "-"}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">{formatDate(fw.uploaded_at)}</td>
                    <td className="px-6 py-4">
                      {fw.is_active ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300">
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm space-x-2">
                      {!fw.is_active && (
                        <button
                          onClick={() => openActivateModal(fw.id)}
                          className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                        >
                          Activate
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(fw.id, fw.version)}
                        className="text-red-600 dark:text-red-400 hover:underline font-medium"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Node Firmware Assignments Table */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Node Firmware Assignments</h2>
        </div>

        {nodes.length === 0 ? (
          <div className="p-6 text-center text-gray-500 dark:text-gray-400">No nodes registered.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-900/50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Node Name</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Device ID</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Running Version</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Target</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {nodes.map((node) => {
                  const target = targets[node.device_id];
                  const nv = nodeVersions[node.device_id];
                  const runningVersion = nv?.firmware_version || null;

                  // Determine target version: per-node target or global active
                  const activeGlobal = versions.find((v) => v.is_active);
                  const targetVersion = target ? target.version : activeGlobal?.version || null;

                  // Determine status
                  let statusLabel, statusClass;
                  if (!runningVersion) {
                    statusLabel = "Unknown";
                    statusClass = "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400";
                  } else if (!targetVersion) {
                    statusLabel = "No Target";
                    statusClass = "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400";
                  } else if (runningVersion === targetVersion) {
                    statusLabel = "Up to Date";
                    statusClass = "bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300";
                  } else {
                    statusLabel = "Pending Update";
                    statusClass = "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300";
                  }

                  return (
                    <tr key={node.id}>
                      <td className="px-6 py-4 text-sm font-medium text-gray-900 dark:text-gray-100">{node.name}</td>
                      <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400 font-mono">{node.device_id}</td>
                      <td className="px-6 py-4">
                        {runningVersion ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800 dark:bg-purple-900/50 dark:text-purple-300">
                            v{runningVersion}
                          </span>
                        ) : (
                          <span className="text-sm text-gray-400 dark:text-gray-500 italic">Not reported</span>
                        )}
                        {nv?.firmware_updated_at && (
                          <span className="block text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                            {formatDate(nv.firmware_updated_at)}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {target ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300">
                            v{target.version}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400">
                            Global{activeGlobal ? ` (v${activeGlobal.version})` : ""}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusClass}`}>
                          {statusLabel}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm">
                        {target && (
                          <button
                            onClick={() => handleClearTarget(node.device_id)}
                            className="text-red-600 dark:text-red-400 hover:underline font-medium"
                          >
                            Clear Target
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Activation Modal */}
      {activateModal && activateModalFw && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-md mx-4 max-h-[80vh] flex flex-col">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Activate v{activateModalFw.version}
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Choose how to deploy this firmware version.
              </p>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <button
                onClick={handleActivateAll}
                className="w-full px-4 py-3 bg-green-600 text-white rounded-md text-sm font-medium hover:bg-green-700"
              >
                Update All Nodes (Global)
              </button>

              <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
                <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
                  Or select specific nodes:
                </p>
                {nodes.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400">No nodes registered.</p>
                ) : (
                  <div className="space-y-2">
                    {nodes.map((node) => (
                      <label
                        key={node.id}
                        className="flex items-center gap-3 p-2 rounded hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedNodes.includes(node.device_id)}
                          onChange={() => toggleNode(node.device_id)}
                          className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500"
                        />
                        <div>
                          <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{node.name}</span>
                          <span className="text-xs text-gray-500 dark:text-gray-400 ml-2 font-mono">{node.device_id}</span>
                        </div>
                      </label>
                    ))}
                  </div>
                )}

                {selectedNodes.length > 0 && (
                  <button
                    onClick={handleActivateSelected}
                    className="mt-3 w-full px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700"
                  >
                    Update Selected ({selectedNodes.length})
                  </button>
                )}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-700">
              <button
                onClick={() => setActivateModal(null)}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-md text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
