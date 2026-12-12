import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Bot, CheckCircle2, X } from "lucide-react";
import {
  API_BASE_URL,
  addProductToCsv,
  applyMarkdown,
  createPurchaseOrder,
  createStore,
  deleteStore,
  fetchInventory,
  loadSampleDataset,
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
import AddProductTab from "./components/AddProductTab";
import SkeletonDashboard from "./components/SkeletonDashboard";
import AiCopilotDrawer from "./components/AiCopilotDrawer";

export default function App() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [showAddStoreModal, setShowAddStoreModal] = useState(false);
  const [creatingStore, setCreatingStore] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);

  const [stores, setStores] = useState([]);
  const [activeStoreId, setActiveStoreId] = useState(null);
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
  const [applyingMarkdownKey, setApplyingMarkdownKey] = useState(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [addingProduct, setAddingProduct] = useState(false);
  const [posAlerts, setPosAlerts] = useState([]);

  const [toast, setToast] = useState(null);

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
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [syncInventoryState, showToast]);

  const handleSelectStore = async (storeId) => {
    setLoading(true);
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

  const handleUploadFile = async (file, targetStoreId = null) => {
    setUploading(true);
    try {
      const data = await uploadSalesCsv(
        file,
        3,
        targetStoreId || activeStoreId
      );
      syncInventoryState(data);
      setShowUploadPanel(false);
      setPosAlerts([]);
      showToast("success", data.message || "Forecast generated successfully.");
    } catch (err) {
      showToast(
        "error",
        err?.response?.data?.error || "CSV upload and ML forecasting failed."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleLoadSample = async () => {
    setUploading(true);
    try {
      const useNetwork = products.length === 0 || activeStoreId === "ALL";
      const data = await loadSampleDataset(activeStoreId, useNetwork);
      syncInventoryState(data);
      setShowUploadPanel(false);
      setPosAlerts([]);
      showToast("success", data.message || "Sample dataset loaded & forecasted.");
    } catch (err) {
      showToast(
        "error",
        err?.response?.data?.error || "Failed to load sample dataset."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleLoadNetworkDemo = async () => {
    setUploading(true);
    try {
      const data = await loadSampleDataset("ALL", true);
      syncInventoryState(data);
      setShowUploadPanel(false);
      setPosAlerts([]);
      showToast(
        "success",
        data.message || "Loaded 3-Store Demo Network with ML forecasts."
      );
    } catch (err) {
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
    <div className="min-h-screen bg-slate-50">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        criticalCount={summary?.critical_count || 0}
        onOpenUpload={() => setShowUploadPanel((v) => !v)}
        onLoadSample={handleLoadSample}
        onOpenCopilot={() => setCopilotOpen(true)}
        loadingSample={uploading}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 left-5 z-50 max-w-md">
          <div
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${
              toast.type === "error"
                ? "border-rose-200 bg-rose-50 text-rose-900"
                : "border-emerald-200 bg-emerald-50 text-emerald-900"
            }`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <p className="text-xs font-medium">{toast.message}</p>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-2 text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating AI Copilot Launcher */}
      {hasData && !copilotOpen && (
        <button
          type="button"
          onClick={() => setCopilotOpen(true)}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl ring-1 ring-indigo-400/40 transition hover:-translate-y-0.5 hover:bg-indigo-600"
        >
          <Bot className="h-4 w-4 text-indigo-300" />
          Ask AI Copilot
        </button>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {stores.length > 0 && (
          <StoreSwitcherBar
            stores={stores}
            storeComparison={storeComparison}
            activeStoreId={activeStoreId}
            onSelectStore={handleSelectStore}
            onOpenAddStore={() => setShowAddStoreModal(true)}
            onLoadNetworkDemo={handleLoadNetworkDemo}
            onDeleteStore={handleDeleteStore}
            loadingNetwork={uploading}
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

        {loading || uploading ? (
          <SkeletonDashboard isProcessing={uploading} />
        ) : activeTab === "add-product" ? (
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
        ) : !hasData ? null : activeTab === "dashboard" ? (
          <>
            <AiBriefingBanner
              briefing={briefing}
              onOpenCopilot={() => setCopilotOpen(true)}
            />
            <KpiCards summary={summary} />
            <ForecastAndSimulator
              products={products}
              selectedProductKey={selectedProductKey}
              onSelectProduct={setSelectedProductKey}
            />
            <AnalyticsChartsGrid
              products={products}
              stores={stores}
              storeComparison={storeComparison}
              activeStoreId={activeStoreId}
              onSelectProduct={(pid, sid) => {
                setSelectedProductKey(`${sid || "default"}::${pid}`);
              }}
            />
            <InventoryTable
              products={products}
              selectedProductKey={selectedProductKey}
              onSelectProduct={setSelectedProductKey}
              onOpenPoModal={setPoModalProduct}
              showStoreBadge={showStoreBadge}
            />
          </>
        ) : activeTab === "optimizer" ? (
          <RopMarkdownTab
            products={products}
            bundles={bundles}
            datasetName={datasetName}
            purchaseOrders={purchaseOrders}
            onOpenPoModal={setPoModalProduct}
            onApplyMarkdown={handleApplyMarkdown}
            applyingMarkdownKey={applyingMarkdownKey}
            showStoreBadge={showStoreBadge}
          />
        ) : (
          <PosSimulatorTab
            products={products}
            datasetName={datasetName}
            recentTransactions={recentTransactions}
            posAlerts={posAlerts}
            onCheckout={handlePosCheckout}
            checkingOut={checkingOut}
            showStoreBadge={showStoreBadge}
          />
        )}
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
