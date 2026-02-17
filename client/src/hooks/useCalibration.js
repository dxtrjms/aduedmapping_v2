import { useState, useEffect, useCallback, useRef } from "react";
import { api } from "../api/client";

export function useCalibration() {
  const [activeSession, setActiveSession] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [connectedNodes, setConnectedNodes] = useState([]);
  const [liveNodes, setLiveNodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const pollRef = useRef(null);

  const fetchSessions = useCallback(async () => {
    try {
      const data = await api.get("/api/calibration/sessions");
      setSessions(data.sessions);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  const fetchActive = useCallback(async () => {
    try {
      const data = await api.get("/api/calibration/active");
      if (data.autoCompleted) {
        // Session was auto-completed by the server
        setActiveSession(null);
        setConnectedNodes([]);
        await fetchSessions();
        return;
      }
      setActiveSession(data.session);
      setConnectedNodes(data.nodes || []);
    } catch (e) {
      setError(e.message);
    }
  }, [fetchSessions]);

  const fetchLiveNodes = useCallback(async () => {
    try {
      const data = await api.get("/api/calibration/live-nodes");
      setLiveNodes(data.nodes || []);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    await Promise.all([fetchSessions(), fetchActive(), fetchLiveNodes()]);
    setLoading(false);
  }, [fetchSessions, fetchActive, fetchLiveNodes]);

  useEffect(() => { load(); }, [load]);

  // Poll every 3 seconds: active session → fetchActive, no session → fetchLiveNodes
  useEffect(() => {
    if (activeSession) {
      pollRef.current = setInterval(fetchActive, 3000);
    } else {
      pollRef.current = setInterval(fetchLiveNodes, 3000);
    }
    return () => clearInterval(pollRef.current);
  }, [activeSession, fetchActive, fetchLiveNodes]);

  const startSession = async (durationMinutes) => {
    setError(null);
    const data = await api.post("/api/calibration/start", { duration_minutes: durationMinutes });
    setActiveSession(data.session);
    setConnectedNodes([]);
    await fetchSessions();
    return data.session;
  };

  const stopSession = async () => {
    setError(null);
    const data = await api.post("/api/calibration/stop");
    setActiveSession(null);
    setConnectedNodes([]);
    await fetchSessions();
    return data;
  };

  const getSession = async (id) => {
    const data = await api.get(`/api/calibration/sessions/${id}`);
    return data;
  };

  const deleteSession = async (id) => {
    await api.del(`/api/calibration/sessions/${id}`);
    await fetchSessions();
  };

  return {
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
    refetch: load,
  };
}
