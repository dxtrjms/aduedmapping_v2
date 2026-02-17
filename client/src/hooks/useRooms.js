import { useState, useEffect, useCallback } from "react";
import { api } from "../api/client";

export function useRooms(canvasId) {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetch_ = useCallback(async () => {
    if (!canvasId) { setRooms([]); setLoading(false); return; }
    setLoading(true);
    try {
      const data = await api.get(`/api/rooms?canvas_id=${canvasId}`);
      setRooms(data.rooms);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [canvasId]);

  useEffect(() => { fetch_(); }, [fetch_]);

  const create = async (body) => {
    const data = await api.post("/api/rooms", { ...body, canvas_id: canvasId });
    setRooms((prev) => [...prev, data.room]);
    return data.room;
  };

  const update = async (id, body) => {
    const data = await api.put(`/api/rooms/${id}`, body);
    setRooms((prev) => prev.map((r) => (r.id === id ? data.room : r)));
    return data.room;
  };

  const remove = async (id) => {
    await api.del(`/api/rooms/${id}`);
    setRooms((prev) => prev.filter((r) => r.id !== id));
  };

  return { rooms, loading, error, refetch: fetch_, create, update, remove };
}
