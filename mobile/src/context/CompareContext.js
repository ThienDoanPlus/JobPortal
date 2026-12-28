import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';

const CompareContext = createContext(null);

export function CompareProvider({ children }) {
  const { showSnackbar } = useAuth();
  const [selectedJobs, setSelectedJobs] = useState([]);

  const toggleJobForCompare = useCallback(
    (job) => {
      setSelectedJobs((prev) => {
        const exists = prev.some((item) => item.id === job.id);
        if (exists) {
          return prev.filter((item) => item.id !== job.id);
        }

        if (prev.length >= 3) {
          showSnackbar('Chỉ có thể chọn tối đa 3 công việc để so sánh cùng lúc.', true);
          return prev;
        }

        if (prev.length > 0 && prev[0].category_id !== job.category_id) {
          showSnackbar(
            `Chỉ có thể so sánh các công việc thuộc cùng lĩnh vực [${prev[0].category_name}].`,
            true
          );
          return prev;
        }

        return [...prev, job];
      });
    },
    [showSnackbar]
  );

  const removeJobFromCompare = useCallback((jobId) => {
    setSelectedJobs((prev) => prev.filter((item) => item.id !== jobId));
  }, []);

  const clearCompare = useCallback(() => setSelectedJobs([]), []);

  const isSelectedForCompare = useCallback(
    (jobId) => selectedJobs.some((item) => item.id === jobId),
    [selectedJobs]
  );

  const value = useMemo(
    () => ({
      selectedJobs,
      toggleJobForCompare,
      removeJobFromCompare,
      clearCompare,
      isSelectedForCompare,
    }),
    [selectedJobs, toggleJobForCompare, removeJobFromCompare, clearCompare, isSelectedForCompare]
  );

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error('useCompare must be used inside CompareProvider');
  return ctx;
}
