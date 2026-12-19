import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { AlertCircle, Bot, X } from "lucide-react";
import { ThemeProvider } from "./context/ThemeContext";
import {
  API_BASE_URL,
  activateCachedDataset,
  addProductToCsv,
  applyMarkdown,
  createPurchaseOrder,
  createStore,
  deleteStore,
  fetchAiBriefing,
  fetchForecastJob,
  fetchInventory,
  loadSampleDataset,
  receivePurchaseOrder,
  submitPosCheckout,
  uploadSalesCsv,
} from "./api/inventoryApi";
import Navbar from "./components/Navbar";
import StoreSwitcherBar from "./components/StoreSwitcherBar";
import CsvUploadBanner from "./components/CsvUploadBanner";
import AiBriefingBanner from "./components/AiBriefingBanner";
import KpiCards from "./components/KpiCards";
import ForecastAndSimulator from "./components/ForecastAndSimulator";
import AnalyticsChartsGrid from "./components/AnalyticsChartsGrid";
import InventoryTable from "./components/InventoryTable";
import PurchaseOrderModal from "./components/PurchaseOrderModal";
import AddStoreModal from "./components/AddStoreModal";
import RopMarkdownTab from "./components/RopMarkdownTab";
import PosSimulatorTab from "./components/PosSimulatorTab";
import ExpensesTab from "./components/ExpensesTab";
import AddProductTab from "./components/AddProductTab";
import SkeletonDashboard, {
  MlPipelineProgressBanner,
} from "./components/SkeletonDashboard";
import PageLoader from "./components/PageLoader";
import AiCopilotDrawer from "./components/AiCopilotDrawer";
import {
  AnimatedCheckmark,
  DashboardStaggerContainer,
  EDITORIAL_EASE,
  TactileButton,
} from "./components/MotionPrimitives";
import {
  computeFileCacheKey,
  getCachedCsvResult,
  setCachedCsvResult,
} from "./utils/csvCache";
import { buildOptimisticCsvPreview } from "./utils/fastClientCsvParser";

function AppShell() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [loading, setLoading] = useState(true);
  const [initialLoading, setInitialLoading] = useState(true);
  const [showPageLoader, setShowPageLoader] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [showAddStoreModal, setShowAddStoreModal] = useState(false);
  const [creatingStore, setCreatingStore] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);

  const [stores, setStores] = useState([]);
  const [activeStoreId, setActiveStoreId] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [regionFilter, setRegionFilter] = useState("ALL");
  const [storeComparison, setStoreComparison] = useState([]);
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [bundles, setBundles] = useState([]);
  const [briefing, setBriefing] = useState(null);
  const [datasetName, setDatasetName] = useState(null);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [selectedProductKey, setSelectedProductKey] = useState(null);

  const [poModalProduct, setPoModalProduct] = useState(null);
  const [submittingPo, setSubmittingPo] = useState(false);
  const [receivingPoId, setReceivingPoId] = useState(null);
  const [expensesRefreshTick, setExpensesRefreshTick] = useState(0);
  const [applyingMarkdownKey, setApplyingMarkdownKey] = useState(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [addingProduct, setAddingProduct] = useState(false);
  const [posAlerts, setPosAlerts] = useState([]);
  const [mlProcessingJob, setMlProcessingJob] = useState(null);
  const activeJobTimerRef = useRef(null);

  const [toast, setToast] = useState(null);

  const stopJobPolling = useCallback(() => {
    if (activeJobTimerRef.current) {
      clearTimeout(activeJobTimerRef.current);
      activeJobTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => stopJobPolling(), [stopJobPolling]);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 5500);
  }, []);

  const syncInventoryState = useCallback((data) => {
    if (data.stores) setStores(data.stores);
    if (data.activeStoreId) setActiveStoreId(data.activeStoreId);
    if (data.storeComparison) setStoreComparison(data.storeComparison);
    setSummary(data.summary || null);
    const list = data.products || [];
    setProducts(list);
    setBundles(data.bundles || []);
    setBriefing(data.briefing || null);
    setDatasetName(data.datasetName || null);
    if (data.recentTransactions) {
      setRecentTransactions(data.recentTransactions);
    }
    if (data.purchaseOrders) {
      setPurchaseOrders(data.purchaseOrders);
    }
    setExpensesRefreshTick((t) => t + 1);
    setSelectedProductKey((prev) => {
      if (
        prev &&
        list.some(
          (p) =>
            `${p.store_id || "default"}::${p.product_id}` === prev ||
            p.product_id === prev
        )
      ) {
        return prev;
      }
      const first = list[0];
      return first ? `${first.store_id || "default"}::${first.product_id}` : null;
    });
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await fetchInventory();
        if (mounted) syncInventoryState(data);
      } catch (err) {
        if (mounted) {
          showToast(
            "error",
            err?.response?.data?.error ||
              `Could not connect to backend API (${API_BASE_URL}).`
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
          setInitialLoading(false);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [syncInventoryState, showToast]);

  const categoryOptions = useMemo(() => {
    const set = new Set();
    for (const p of products) {
      if (p.ai_cluster) set.add(p.ai_cluster);
    }
    return Array.from(set);
  }, [products]);

  const regionOptions = useMemo(() => {
    const set = new Set();
    for (const s of stores) {
      if (s.location) set.add(s.location);
    }
    return Array.from(set);
  }, [stores]);

  const filteredProducts = useMemo(() => {
    if (categoryFilter === "ALL" && regionFilter === "ALL") return products;
    return products.filter((p) => {
      if (categoryFilter !== "ALL" && p.ai_cluster !== categoryFilter) {
        return false;
      }
      if (regionFilter !== "ALL" && p.store_location !== regionFilter) {
        return false;
      }
      return true;
    });
  }, [products, categoryFilter, regionFilter]);

  const filteredSummary = useMemo(() => {
    if (!summary) return null;
    if (categoryFilter === "ALL" && regionFilter === "ALL") return summary;
    const list = filteredProducts;
    const avgAccuracy =
      list.length > 0
        ? Number(
            (
              list.reduce((acc, p) => acc + (p.accuracy_pct || 80), 0) /
              list.length
            ).toFixed(1)
          )
        : 0;
    return {
      ...summary,
      total_products: list.length,
      total_inventory_value: Number(
        list.reduce((acc, p) => acc + (p.inventory_value || 0), 0).toFixed(2)
      ),
      critical_count: list.filter((p) => p.status === "CRITICAL").length,
      warning_count: list.filter((p) => p.status === "WARNING").length,
      healthy_count: list.filter((p) => p.status === "HEALTHY").length,
      overstock_count: list.filter((p) => p.is_overstock).length,
      total_predicted_14d_demand: Number(
        list.reduce((acc, p) => acc + (p.predicted_14d_demand || 0), 0).toFixed(2)
      ),
      avg_forecast_accuracy_pct: avgAccuracy,
      total_anomalies: list.reduce((acc, p) => acc + (p.anomaly_count || 0), 0),
    };
  }, [summary, filteredProducts, categoryFilter, regionFilter]);

  const handleSelectStore = async (storeId) => {
    setLoading(true);
    setCategoryFilter("ALL");
    setRegionFilter("ALL");
    try {
      const data = await fetchInventory(storeId);
      syncInventoryState(data);
      setPosAlerts([]);
    } catch (err) {
      showToast(
        "error",
        err?.response?.data?.error || "Failed to switch store view."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCreateStore = async (payload) => {
    setCreatingStore(true);
    try {
      const data = await createStore(payload);
      syncInventoryState(data);
      setShowAddStoreModal(false);
      setPosAlerts([]);
      showToast("success", data.message || "Store created successfully.");
      return true;
    } catch (err) {
      showToast(
        "error",
        err?.response?.data?.error || "Failed to create store."
      );
      return false;
    } finally {
      setCreatingStore(false);
    }
  };

  const handleDeleteStore = async (store) => {
    setLoading(true);
    try {
      const data = await deleteStore(store.store_id);
      syncInventoryState(data);
      showToast("success", data.message || `Removed store ${store.name}.`);
    } catch (err) {
      showToast(
        "error",
        err?.response?.data?.error || "Failed to delete store."
      );
    } finally {
      setLoading(false);
    }
  };

  const pollBackgroundMlJob = useCallback(
    (jobId, storeScope, cacheKey = null, datasetLabel = null) => {
      stopJobPolling();
      setMlProcessingJob({
        jobId,
        stage: "Running ML tournament & IsolationForest anomaly scan...",
      });

      let attempts = 0;
      const pollOnce = async () => {
        attempts += 1;
        try {
          const job = await fetchForecastJob(jobId);
          if (job.status === "completed") {
            let finalBriefing = job.briefing || null;
            syncInventoryState(job);
            if (!finalBriefing) {
              try {
                const briefRes = await fetchAiBriefing(
                  job.activeStoreId || storeScope
                );
                if (briefRes?.briefing) {
                  finalBriefing = briefRes.briefing;
                  setBriefing(finalBriefing);
                }
              } catch {
                // Keep dashboard state even if optional briefing fetch fails
              }
            }
            const resolvedKey = job.cacheKey || cacheKey;
            if (resolvedKey && job.products?.length) {
              setCachedCsvResult(resolvedKey, {
                datasetName: datasetLabel || job.datasetName,
                mlReady: true,
                payload: { ...job, briefing: finalBriefing },
              });
            }
            setMlProcessingJob(null);
            showToast(
              "success",
              "ML forecasts, clusters & AI Executive Briefing ready!"
            );
            return;
          }
          if (job.status === "failed") {
            setMlProcessingJob(null);
            showToast(
              "error",
              job.error ||
                "Background ML refinement failed; showing baseline data."
            );
            return;
          }
          setMlProcessingJob({
            jobId,
            stage: job.stage || "Running ML forecast tournament...",
          });
        } catch {
          // Transient poll error; keep retrying
        }

        if (attempts < 160) {
          activeJobTimerRef.current = setTimeout(pollOnce, 450);
        } else {
          setMlProcessingJob(null);
        }
      };

      activeJobTimerRef.current = setTimeout(pollOnce, 350);
    },
    [stopJobPolling, syncInventoryState, showToast]
  );

  const handleUploadFile = async (file, targetStoreId = null) => {
    stopJobPolling();
    setMlProcessingJob(null);
    setCategoryFilter("ALL");
    setRegionFilter("ALL");

    const scope = targetStoreId || activeStoreId;
    let clientCacheKey = null;
    let localHit = null;
    let appliedLocalPreview = false;

    try {
      clientCacheKey = await computeFileCacheKey(file, 3);
      localHit = await getCachedCsvResult(clientCacheKey);
      if (localHit?.payload?.products?.length) {
        const canPreviewDirectly =
          !scope ||
          scope === "ALL" ||
          localHit.payload.activeStoreId === "ALL" ||
          localHit.payload.activeStoreId === scope;
        if (canPreviewDirectly) {
          syncInventoryState(localHit.payload);
          setShowUploadPanel(false);
          setPosAlerts([]);
          appliedLocalPreview = true;
        }
      }
    } catch {
      // Ignore client hash/storage read error and continue with upload
    }

    // Instant browser-side CSV preview (<20ms) when not cached yet
    if (!appliedLocalPreview) {
      try {
        const csvText = await file.text();
        const preview = buildOptimisticCsvPreview(csvText, {
          filename: file.name,
          requestedStoreId: scope,
          existingStores: stores,
          leadTimeDays: 3,
        });
        if (preview?.error) {
          showToast("error", preview.error);
          return;
        }
        if (preview?.products?.length) {
          syncInventoryState(preview);
          setShowUploadPanel(false);
          setPosAlerts([]);
          appliedLocalPreview = true;
          setMlProcessingJob({
            jobId: "syncing",
            stage: "Syncing CSV & queuing ML forecast tournament...",
          });
        }
      } catch {
        // Fallback to server-only upload if browser text read fails
      }
    }

    if (!appliedLocalPreview) {
      setUploading(true);
    }

    try {
      if (clientCacheKey && localHit?.payload?.products?.length) {
        const activated = await activateCachedDataset({
          cacheKey: clientCacheKey,
          storeId: scope,
          filename: file.name,
          leadTimeDays: 3,
        });
        if (activated?.cacheHit && activated.products?.length) {
          syncInventoryState(activated);
          setShowUploadPanel(false);
          setPosAlerts([]);
          setCachedCsvResult(activated.cacheKey || clientCacheKey, {
            datasetName: file.name,
            mlReady: true,
            payload: activated,
          });
          showToast(
            "success",
            activated.message ||
              `Loaded cached forecast for ${file.name} instantaneously.`
          );
          return;
        }
      }

      const data = await uploadSalesCsv(file, 3, scope);
      syncInventoryState(data);
      setShowUploadPanel(false);
      setPosAlerts([]);
      showToast("success", data.message || "CSV ingested.");

      const resolvedKey = data.cacheKey || clientCacheKey;
      if (data.cacheHit && resolvedKey && data.products?.length) {
        setMlProcessingJob(null);
        setCachedCsvResult(resolvedKey, {
          datasetName: file.name,
          mlReady: true,
          payload: data,
        });
      }

      if (data.jobId && data.jobStatus === "processing") {
        pollBackgroundMlJob(
          data.jobId,
          data.activeStoreId || scope,
          resolvedKey,
          file.name
        );
      } else {
        setMlProcessingJob(null);
        if (!data.briefing && data.products?.length) {
          fetchAiBriefing(data.activeStoreId || scope)
            .then((b) => {
              if (b?.briefing) setBriefing(b.briefing);
            })
            .catch(() => {});
        }
      }
    } catch (err) {
      setMlProcessingJob(null);
      showToast(
        "error",
        err?.response?.data?.error ||
          "Could not reach backend server for CSV sync (showing local preview)."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleLoadSample = async () => {
    const wasUploadOpen = showUploadPanel;
    setUploading(true);
    setShowUploadPanel(false);
    setCategoryFilter("ALL");
    setRegionFilter("ALL");
    try {
      const useNetwork = products.length === 0 || activeStoreId === "ALL";
      const data = await loadSampleDataset(activeStoreId, useNetwork);
      syncInventoryState(data);
      setPosAlerts([]);
      showToast(
        "success",
        data.message || "Sample dataset loaded & forecasted."
      );
    } catch (err) {
      if (wasUploadOpen) setShowUploadPanel(true);
      showToast(
        "error",
        err?.response?.data?.error || "Failed to load sample dataset."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleLoadNetworkDemo = async () => {
    const wasUploadOpen = showUploadPanel;
    setUploading(true);
    setShowUploadPanel(false);
    setCategoryFilter("ALL");
    setRegionFilter("ALL");
    try {
      const data = await loadSampleDataset("ALL", true);
      syncInventoryState(data);
      setPosAlerts([]);
      showToast(
        "success",
        data.message || "Loaded 3-Store Demo Network with ML forecasts."
      );
    } catch (err) {
      if (wasUploadOpen) setShowUploadPanel(true);
      showToast(
        "error",
        err?.response?.data?.error || "Failed to load 3-store demo network."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleCreatePo = async (payload) => {
    setSubmittingPo(true);
    try {
      const data = await createPurchaseOrder({
        ...payload,
        return_store_id: activeStoreId,
      });
      syncInventoryState(data);
      setPoModalProduct(null);
      setExpensesRefreshTick((t) => t + 1);
      showToast("success", data.message);
    } catch (err) {
      showToast(
        "error",
        err?.response?.data?.error || "Failed to create Purchase Order."
      );
    } finally {
      setSubmittingPo(false);
    }
  };

  const handleReceivePo = async (poIdentifier) => {
    setReceivingPoId(poIdentifier);
    try {
      const data = await receivePurchaseOrder(poIdentifier, activeStoreId);
      syncInventoryState(data);
      setExpensesRefreshTick((t) => t + 1);
      showToast("success", data.message);
    } catch (err) {
      showToast(
        "error",
        err?.response?.data?.error || "Failed to mark Purchase Order as received."
      );
    } finally {
      setReceivingPoId(null);
    }
  };

  const handleApplyMarkdown = async (productId, storeId) => {
    const mdKey = `${storeId || activeStoreId || "default"}::${productId}`;
    setApplyingMarkdownKey(mdKey);
    try {
      const data = await applyMarkdown(
        productId,
        storeId || activeStoreId,
        activeStoreId
      );
      syncInventoryState(data);
      showToast("success", data.message);
    } catch (err) {
      showToast(
        "error",
        err?.response?.data?.error || "Failed to apply markdown."
      );
    } finally {
      setApplyingMarkdownKey(null);
    }
  };

  const handlePosCheckout = async (items) => {
    setCheckingOut(true);
    try {
      const data = await submitPosCheckout(
        items,
        activeStoreId,
        activeStoreId
      );
      syncInventoryState(data);
      setPosAlerts(data.alerts || []);
      setExpensesRefreshTick((t) => t + 1);
      if (data.alerts?.length > 0) {
        showToast("error", data.alerts[0].message);
      } else {
        showToast("success", "POS sale completed and MongoDB stock updated.");
      }
      return true;
    } catch (err) {
      showToast(
        "error",
        err?.response?.data?.error || "POS checkout failed."
      );
      return false;
    } finally {
      setCheckingOut(false);
    }
  };

  const handleAddProduct = async (productPayload) => {
    setAddingProduct(true);
    try {
      const data = await addProductToCsv(productPayload);
      syncInventoryState(data);
      if (data.addedProduct?.product_id) {
        const sId =
          data.addedProduct.store_id || productPayload.store_id || "default";
        setSelectedProductKey(`${sId}::${data.addedProduct.product_id}`);
      }
      showToast("success", data.message || "Product added to active CSV.");
      return true;
    } catch (err) {
      showToast(
        "error",
        err?.response?.data?.error || "Failed to add product to CSV."
      );
      return false;
    } finally {
      setAddingProduct(false);
    }
  };

  const hasData = products.length > 0;
  const showStoreBadge = activeStoreId === "ALL" || stores.length > 1;

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F8FAFC] text-[#0F172A] transition-colors duration-200 dark:bg-[#090D16] dark:text-[#F8FAFC]">
      {showPageLoader && (
        <PageLoader
          isLoading={initialLoading}
          onComplete={() => setShowPageLoader(false)}
          title="UpStock AI"
        />
      )}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        criticalCount={filteredSummary?.critical_count || 0}
        totalProducts={filteredSummary?.total_products || 0}
        storeCount={stores.length || 1}
        onOpenUpload={() => setShowUploadPanel((v) => !v)}
        onLoadSample={handleLoadSample}
        onOpenCopilot={() => setCopilotOpen(true)}
        loadingSample={uploading}
        isRefreshing={loading || uploading}
      />

      {/* Animated Toast Notification with SVG Checkmark Draw */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.message}
            initial={{ opacity: 0, x: -20, y: 10 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, x: -20, y: 10 }}
            transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
            className="fixed bottom-4 left-4 right-4 z-50 sm:bottom-5 sm:left-5 sm:right-auto sm:max-w-md"
          >
            <div
              className={`flex items-start gap-3 rounded-xl border bg-white/95 px-4 py-3 shadow-lg backdrop-blur-md dark:bg-[#0F172A]/95 ${
                toast.type === "error"
                  ? "border-rose-200 text-[#0F172A] dark:border-rose-500/30 dark:text-white"
                  : "border-teal-200 text-[#0F172A] dark:border-teal-500/30 dark:text-white"
              }`}
            >
              {toast.type === "error" ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48] dark:text-rose-400" />
              ) : (
                <AnimatedCheckmark className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488] dark:text-teal-400" />
              )}
              <p className="text-xs font-medium">{toast.message}</p>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="ml-2 text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating AI Copilot Launcher */}
      <AnimatePresence>
        {hasData && !copilotOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
            className="fixed bottom-4 right-4 z-40 sm:bottom-5 sm:right-5"
          >
            <TactileButton
              onClick={() => setCopilotOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-[#1E293B] dark:border-[#1E293B] dark:bg-teal-500 dark:text-[#090D16] dark:hover:bg-teal-400 sm:gap-2 sm:px-4 sm:py-2.5"
            >
              <Bot className="h-4 w-4 text-[#0D9488] dark:text-[#090D16]" />
              <span>Ask AI Copilot</span>
            </TactileButton>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="mx-auto max-w-7xl px-4 pt-5 pb-24 sm:px-6 sm:py-6 sm:pb-12 lg:px-8">
        {stores.length > 0 && (
          <StoreSwitcherBar
            stores={stores}
            activeStoreId={activeStoreId}
            onSelectStore={handleSelectStore}
            categoryFilter={categoryFilter}
            onChangeCategory={setCategoryFilter}
            categoryOptions={categoryOptions}
            regionFilter={regionFilter}
            onChangeRegion={setRegionFilter}
            regionOptions={regionOptions}
            onOpenAddStore={() => setShowAddStoreModal(true)}
            onLoadNetworkDemo={handleLoadNetworkDemo}
            onDeleteStore={handleDeleteStore}
            loadingNetwork={uploading}
            loadingData={loading || uploading}
          />
        )}

        <CsvUploadBanner
          hasData={hasData}
          showUploadPanel={showUploadPanel}
          onClose={() => setShowUploadPanel(false)}
          onUploadFile={handleUploadFile}
          onLoadSample={handleLoadSample}
          uploading={uploading}
          stores={stores}
          activeStoreId={activeStoreId}
        />

        <AnimatePresence mode="wait">
          {loading || uploading ? (
            <motion.div
              key="skeleton"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              <SkeletonDashboard isProcessing={uploading} />
            </motion.div>
          ) : activeTab === "add-product" ? (
            <motion.div
              key="add-product"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
            >
              <AddProductTab
                products={products}
                stores={stores}
                activeStoreId={activeStoreId}
                datasetName={datasetName}
                onAddProduct={handleAddProduct}
                addingProduct={addingProduct}
                onViewProductChart={(key) => {
                  setSelectedProductKey(key);
                  setActiveTab("dashboard");
                }}
              />
            </motion.div>
          ) : activeTab === "expenses" ? (
            <motion.div
              key={`expenses-${activeStoreId || "ALL"}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
            >
              <ExpensesTab
                activeStoreId={activeStoreId}
                datasetName={datasetName}
                products={filteredProducts}
                onOpenPoModal={setPoModalProduct}
                onReceivePo={handleReceivePo}
                receivingPoId={receivingPoId}
                onGoToPos={() => setActiveTab("pos")}
                refreshTrigger={expensesRefreshTick}
              />
            </motion.div>
          ) : !hasData ? null : activeTab === "dashboard" ? (
            <motion.div
              key={`dashboard-${activeStoreId || "init"}-${categoryFilter}-${regionFilter}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
            >
              <DashboardStaggerContainer>
                <AnimatePresence>
                  {mlProcessingJob && <MlPipelineProgressBanner />}
                </AnimatePresence>
                <AiBriefingBanner
                  briefing={briefing}
                  loading={Boolean(mlProcessingJob)}
                  onOpenCopilot={() => setCopilotOpen(true)}
                />
                <KpiCards summary={filteredSummary} />
                <ForecastAndSimulator
                  products={filteredProducts}
                  selectedProductKey={selectedProductKey}
                  onSelectProduct={setSelectedProductKey}
                />
                <AnalyticsChartsGrid
                  products={filteredProducts}
                  stores={stores}
                  storeComparison={storeComparison}
                  activeStoreId={activeStoreId}
                  onSelectProduct={(pid, sid) => {
                    setSelectedProductKey(`${sid || "default"}::${pid}`);
                  }}
                />
                <InventoryTable
                  products={filteredProducts}
                  selectedProductKey={selectedProductKey}
                  onSelectProduct={setSelectedProductKey}
                  onOpenPoModal={setPoModalProduct}
                  showStoreBadge={showStoreBadge}
                />
              </DashboardStaggerContainer>
            </motion.div>
          ) : activeTab === "optimizer" ? (
            <motion.div
              key="optimizer"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
            >
              <RopMarkdownTab
                products={filteredProducts}
                bundles={bundles}
                datasetName={datasetName}
                purchaseOrders={purchaseOrders}
                onOpenPoModal={setPoModalProduct}
                onApplyMarkdown={handleApplyMarkdown}
                applyingMarkdownKey={applyingMarkdownKey}
                showStoreBadge={showStoreBadge}
              />
            </motion.div>
          ) : (
            <motion.div
              key="pos"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
            >
              <PosSimulatorTab
                products={filteredProducts}
                datasetName={datasetName}
                recentTransactions={recentTransactions}
                posAlerts={posAlerts}
                onCheckout={handlePosCheckout}
                checkingOut={checkingOut}
                showStoreBadge={showStoreBadge}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <PurchaseOrderModal
        product={poModalProduct}
        onClose={() => setPoModalProduct(null)}
        onSubmitPo={handleCreatePo}
        submitting={submittingPo}
      />

      <AddStoreModal
        open={showAddStoreModal}
        onClose={() => setShowAddStoreModal(false)}
        onCreateStore={handleCreateStore}
        submitting={creatingStore}
      />

      <AiCopilotDrawer
        open={copilotOpen}
        onClose={() => setCopilotOpen(false)}
        activeStoreId={activeStoreId}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <AppShell />
      </MotionConfig>
    </ThemeProvider>
  );
}
