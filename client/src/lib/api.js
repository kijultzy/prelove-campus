const TOKEN_KEY = 'pc_token';

export const Api = {
  getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
  },
  setToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch { /* abaikan */ }
  },

  async request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = Api.getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const isForm = options.body instanceof FormData;
    const reqOptions = { ...options, headers };
    if (!isForm && options.body && typeof options.body === 'object') {
      headers['Content-Type'] = 'application/json';
      reqOptions.body = JSON.stringify(options.body);
    }

    const res = await fetch('/api' + path, reqOptions);
    let data = {};
    try { data = await res.json(); } catch { data = {}; }

    if (!res.ok) {
      if (res.status === 401 && path !== '/auth/login' && path !== '/auth/change-password') {
        Api.setToken('');
      }
      const err = new Error(data.error || `Permintaan gagal (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  },

  // Auth
  me: () => Api.request('/auth/me'),
  login: (body) => Api.request('/auth/login', { method: 'POST', body }),
  demo: (role) => Api.request('/auth/demo', { method: 'POST', body: { role } }),
  register: (body) => Api.request('/auth/register', { method: 'POST', body }),
  resendOtp: (body) => Api.request('/auth/resend-otp', { method: 'POST', body }),
  verifyOtp: (body) => Api.request('/auth/verify-otp', { method: 'POST', body }),
  forgotPassword: (email) => Api.request('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (body) => Api.request('/auth/reset-password', { method: 'POST', body }),
  changePassword: (body) => Api.request('/auth/change-password', { method: 'POST', body }),
  switchRole: (role) => Api.request('/auth/role', { method: 'PATCH', body: { role } }),
  saveProfile: (body) => Api.request('/auth/profile', { method: 'PATCH', body }),

  // Products & AI
  listProducts: (qs = '') => Api.request('/products' + (qs ? '?' + qs : '')),
  getProduct: (id, { track = true } = {}) =>
    Api.request('/products/' + encodeURIComponent(id) + (track ? '' : '?track=0')),
  createProduct: (formData) => Api.request('/products', { method: 'POST', body: formData }),
  updateProduct: (id, formData) => Api.request('/products/' + encodeURIComponent(id), { method: 'PUT', body: formData }),
  updateProductStatus: (id, status) =>
    Api.request('/products/' + encodeURIComponent(id) + '/status', { method: 'PATCH', body: { status } }),
  deleteProduct: (id) => Api.request('/products/' + encodeURIComponent(id), { method: 'DELETE' }),
  reportProduct: (id, body) =>
    Api.request('/products/' + encodeURIComponent(id) + '/report', { method: 'POST', body }),
  addProductComment: (id, body) =>
    Api.request('/products/' + encodeURIComponent(id) + '/comments', { method: 'POST', body }),
  estimatePrice: (body) => Api.request('/ai/estimate', { method: 'POST', body }),

  // Sellers
  getStore: (id) => Api.request('/sellers/' + encodeURIComponent(id)),
  getSellerDashboard: () => Api.request('/seller/dashboard'),
  getSellerListings: () => Api.request('/seller/listings'),
  getSellerPayments: () => Api.request('/seller/payments'),

  // Orders & Reviews
  createOrder: (body) => Api.request('/orders', { method: 'POST', body }),
  getBuyerOrders: () => Api.request('/orders/buyer'),
  getSellerOrders: () => Api.request('/orders/seller'),
  updateOrderStatus: (id, status, extra = {}) =>
    Api.request('/orders/' + encodeURIComponent(id) + '/status', { method: 'PATCH', body: { status, ...extra } }),
  rescheduleOrder: (id, body) =>
    Api.request('/orders/' + encodeURIComponent(id) + '/reschedule', { method: 'PATCH', body }),
  confirmOrderSchedule: (id) =>
    Api.request('/orders/' + encodeURIComponent(id) + '/confirm-schedule', { method: 'POST' }),
  reviewOrder: (id, body) =>
    Api.request('/orders/' + encodeURIComponent(id) + '/review', { method: 'POST', body }),

  // Wishlist
  getWishlist: () => Api.request('/wishlist'),
  addWish: (id) => Api.request('/wishlist/' + encodeURIComponent(id), { method: 'POST' }),
  removeWish: (id) => Api.request('/wishlist/' + encodeURIComponent(id), { method: 'DELETE' }),

  // Points & Vouchers
  getPoints: () => Api.request('/points'),
  redeemPoints: (cost) => Api.request('/points/redeem', { method: 'POST', body: { cost } }),

  // Tickets
  getTickets: () => Api.request('/tickets'),
  createTicket: (formData) => Api.request('/tickets', { method: 'POST', body: formData }),

  // Notifications
  getNotifications: () => Api.request('/notifications'),
  markNotificationsRead: () => Api.request('/notifications/read', { method: 'PATCH' }),

  // Admin & Stats
  getStats: () => Api.request('/stats'),
  getAdminOverview: () => Api.request('/admin/overview'),
  resolveAdminReport: (id, body) =>
    Api.request('/admin/reports/' + encodeURIComponent(id), { method: 'PATCH', body }),
  replyAdminTicket: (id, body) =>
    Api.request('/admin/tickets/' + encodeURIComponent(id), { method: 'PATCH', body }),
};
