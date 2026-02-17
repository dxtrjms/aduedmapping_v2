import { useState, useEffect, useCallback } from "react";
import { api } from "../api/client";

export function useFirmware() {
  const [versions, setVersions] = useState([]);
  const [targets, setTargets] = useState({});
  const [nodeVersions, setNodeVersions] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetch_ = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get("/api/firmware");
      setVersions(data.versions);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTargets = useCallback(async () => {
    try {
      const data = await api.get("/api/firmware/targets");
      setTargets(data.targets);
      setNodeVersions(data.nodeVersions || {});
    } catch (e) {
      // targets table may not exist yet; ignore
    }
  }, []);

  useEffect(() => {
    fetch_();
    fetchTargets();
  }, [fetch_, fetchTargets]);

  const upload = async (file, version, notes, onProgress) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("version", version);
    if (notes) formData.append("notes", notes);

    const res = await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/firmware/upload");
      xhr.withCredentials = true;

      if (onProgress) {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
        };
      }

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) resolve(data);
          else reject(new Error(data.error || "Upload failed"));
        } catch {
          reject(new Error("Upload failed"));
        }
      };

      xhr.onerror = () => reject(new Error("Network error"));
      xhr.send(formData);
    });

    await fetch_();
    return res.firmware;
  };

  const activate = async (id, mode = "all", device_ids = []) => {
    await api.put(`/api/firmware/${id}/activate`, { mode, device_ids });
    await fetch_();
    await fetchTargets();
  };

  const removeTarget = async (deviceId) => {
    await api.del(`/api/firmware/targets/${deviceId}`);
    await fetchTargets();
  };

  const remove = async (id) => {
    await api.del(`/api/firmware/${id}`);
    setVersions((prev) => prev.filter((v) => v.id !== id));
    await fetchTargets();
  };

  return { versions, targets, nodeVersions, loading, error, upload, activate, remove, removeTarget, refetch: fetch_ };
}
