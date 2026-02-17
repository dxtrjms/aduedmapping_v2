import { useState, useEffect, useCallback } from "react";
import { api } from "../api/client";

export function useBuildingElements(canvasId) {
  const [elements, setElements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetch_ = useCallback(async () => {
    if (!canvasId) { setElements([]); setLoading(false); return; }
    setLoading(true);
    try {
      const data = await api.get(`/api/building-elements?canvas_id=${canvasId}`);
      setElements(data.elements);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [canvasId]);

  useEffect(() => { fetch_(); }, [fetch_]);

  const create = async (body) => {
    const data = await api.post("/api/building-elements", { ...body, canvas_id: canvasId });
    setElements((prev) => [...prev, data.element]);
    return data.element;
  };

  const update = async (id, body) => {
    const data = await api.put(`/api/building-elements/${id}`, body);
    setElements((prev) => prev.map((e) => (e.id === id ? data.element : e)));
    return data.element;
  };

  const remove = async (id) => {
    await api.del(`/api/building-elements/${id}`);
    setElements((prev) => prev.filter((e) => e.id !== id));
  };

  return { elements, loading, error, refetch: fetch_, create, update, remove };
}
