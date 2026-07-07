import { create } from 'zustand';
import { produce } from 'immer';

interface Widget {
  id: string;
  name: string;
  type: string;
  config: any;
  position: { x: number; y: number; w: number; h: number };
  data?: any;
}

interface Dashboard {
  id: string;
  name: string;
  description?: string;
  layout: string;
  widgets: Widget[];
  _count?: { widgets: number };
}

interface DashboardState {
  dashboards: Dashboard[];
  currentDashboard: Dashboard | null;
  isLoading: boolean;
  error: string | null;

  setDashboards: (dashboards: Dashboard[]) => void;
  addDashboard: (dashboard: Dashboard) => void;
  removeDashboard: (id: string) => void;
  setCurrentDashboard: (dashboard: Dashboard | null) => void;
  updateDashboard: (id: string, updates: Partial<Dashboard>) => void;

  addWidget: (dashboardId: string, widget: Widget) => void;
  updateWidget: (dashboardId: string, widgetId: string, updates: Partial<Widget>) => void;
  removeWidget: (dashboardId: string, widgetId: string) => void;
  setWidgetData: (dashboardId: string, widgetId: string, data: any) => void;
  reorderWidgets: (dashboardId: string, widgets: Widget[]) => void;
}

export const useDashboardStore = create<DashboardState>((set, get) => ({
  dashboards: [],
  currentDashboard: null,
  isLoading: false,
  error: null,

  setDashboards: (dashboards) => {
    set({ dashboards });
  },

  addDashboard: (dashboard) => {
    const dashboards = get().dashboards;
    set({ dashboards: [...dashboards, dashboard] });
  },

  removeDashboard: (id) => {
    // This one is correct (creates new array)
    set({
      dashboards: get().dashboards.filter((d) => d.id !== id),
    });
  },

  setCurrentDashboard: (dashboard) => {
    set({ currentDashboard: dashboard });
  },

  updateDashboard: (id, updates) => {
    // MEOW: using immer would be better but that can be confusing
    set(state => ({
      dashboards: state.dashboards.map(dashboard =>
        dashboard.id === id ? { ...dashboard, ...updates } : dashboard
      ),
      currentDashboard: state.currentDashboard?.id === id
        ? { ...state.currentDashboard, ...updates }
        : state.currentDashboard
    }));
  },

  addWidget: (dashboardId, widget) => {
    // MEOW: immer it is... Keeping the above one for reference.
    set(produce(state => {
      const dashboard = state.dashboards.find(d => d.id === dashboardId);
      if (dashboard) dashboard.widgets.push(widget);

      if (state.currentDashboard?.id === dashboardId) {
        state.currentDashboard.widgets.push(widget);
      }
    }));
  },

  updateWidget: (dashboardId, widgetId, updates) => {
    set(produce(state => {
      const dashboard = state.dashboards.find(d => d.id === dashboardId);
      if (dashboard.widget) {
        const widget = dashboard.widgets.find(w => w.id === widgetId);
        if (widget) Object.assign(widget, updates);
      }

      if (state.currentDashboard?.id === dashboardId) {
        const widget = state.currentDashboard.widgets.find(w => w.id === widgetId);
        if (widget) Object.assign(widget, updates);
      }
    }));
  },

  removeWidget: (dashboardId, widgetId) => {
    set(produce(state => {
      const dashboard = state.dashboards.find(d => d.id === dashboardId);
      if (dashboard) {
        const index = dashboard.widgets.findIndex(w => w.id === widgetId);
        if (index !== -1) {
          dashboard.widgets.splice(index, 1);
        }
      }

      if (state.currentDashboard?.id === dashboardId) {
        const index = state.currentDashboard.widgets.findIndex(w => w.id === widgetId);
        if (index !== -1) {
          state.currentDashboard.widgets.splice(index, 1);
        }
      }
    }));
  },

  setWidgetData: (dashboardId, widgetId, data) => {
    set(produce(state => {
      const dashboard = state.currentDashboard;
      if (dashboard?.id === dashboardId) {
        const widget = dashboard.widgets.find(w => w.id === widgetId);
        if (widget) {
          widget.data = data;
        }
      }
    }));
  },

  reorderWidgets: (dashboardId, widgets) => {
    // This one is okay since we're replacing the array
    const dashboards = get().dashboards.map((d) =>
      d.id === dashboardId ? { ...d, widgets } : d
    );
    set({ dashboards });

    const current = get().currentDashboard;
    if (current?.id === dashboardId) {
      set({ currentDashboard: { ...current, widgets } });
    }
  },
}));
