import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityIndicator, FlatList, Image, Pressable, RefreshControl, SafeAreaView,
  StatusBar, StyleSheet, Text, TextInput, View,
} from 'react-native';

type Department = 'All' | 'Men' | 'Women' | 'Kids';
type Product = {
  id: string; name: string; nameAm?: string; department: Exclude<Department, 'All'>;
  category?: string; price: number; compareAtPrice?: number; brand?: string;
  thumbnail?: string; thumbnails?: string[]; images?: string[]; rating?: number;
  reviewCount?: number; badge?: string; status?: string; approvalStatus?: string;
  variants?: Array<{ id: string; size: string; color: string; stock: number }>; 
};
type Screen = 'shop' | 'wishlist' | 'cart' | 'product' | 'account';
type PublicUser = { id: string; name: string; identifier?: string; phone?: string; email?: string; role?: string };

const API_BASE = 'https://belikaonlinestore.ai.studio';
const DEPARTMENTS: Department[] = ['All', 'Women', 'Men', 'Kids'];
const money = (value: number) => `ETB ${Number(value || 0).toLocaleString('en-ET')}`;
const imageFor = (p: Product) => p.thumbnails?.[0] || p.thumbnail || p.images?.[0];

export default function App() {
  const [products, setProducts] = useState<Product[]>([]);
  const [department, setDepartment] = useState<Department>('All');
  const [screen, setScreen] = useState<Screen>('shop');
  const [selected, setSelected] = useState<Product | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [token, setToken] = useState('');
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [checkoutName, setCheckoutName] = useState('');
  const [checkoutPhone, setCheckoutPhone] = useState('');
  const [checkoutAddress, setCheckoutAddress] = useState('');
  const [orderBusy, setOrderBusy] = useState(false);
  const [orderMessage, setOrderMessage] = useState('');
  const [localStateReady, setLocalStateReady] = useState(false);

  const loadProducts = useCallback(async () => {
    try {
      setError('');
      const response = await fetch(`${API_BASE}/api/products`, { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Store server returned ${response.status}`);
      const payload = await response.json();
      if (!Array.isArray(payload.products)) throw new Error('The store returned an unexpected catalogue response.');
      setProducts(payload.products);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the store.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
    (async () => {
      try {
        const saved = await AsyncStorage.getItem('belika:auth:token');
        if (!saved) return;
        const response = await fetch(API_BASE + '/api/auth/me', { headers: { Authorization: 'Bearer ' + saved } });
        if (!response.ok) { await AsyncStorage.removeItem('belika:auth:token'); return; }
        const payload = await response.json();
        setToken(saved);
        setUser(payload.user ?? null);
      } catch { /* Store browsing remains available while signed out/offline. */ }
    })();
  }, [loadProducts]);

  const signIn = async () => {
    if (!loginIdentifier.trim() || !loginPassword) { setAuthError('Enter your phone, username or email and password/PIN.'); return; }
    setAuthBusy(true); setAuthError('');
    try {
      const response = await fetch(API_BASE + '/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: loginIdentifier.trim(), password: loginPassword, rememberMe: true }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.token) throw new Error(payload.error || 'Sign in failed.');
      await AsyncStorage.setItem('belika:auth:token', payload.token);
      setToken(payload.token); setUser(payload.user ?? null); setLoginPassword(''); setAuthError('');
    } catch (e) { setAuthError(e instanceof Error ? e.message : 'Could not sign in.'); }
    finally { setAuthBusy(false); }
  };

  const signOut = async () => {
    try {
      if (token) await fetch(API_BASE + '/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } });
    } catch { /* Clear local credentials even if the network is unavailable. */ }
    await AsyncStorage.removeItem('belika:auth:token');
    setToken(''); setUser(null); setScreen('shop');
  };

  useEffect(() => {
    (async () => {
      try {
        const savedCart = await AsyncStorage.getItem('belika:cart:v1');
        const savedWishlist = await AsyncStorage.getItem('belika:wishlist:v1');
        if (savedCart) setCart(JSON.parse(savedCart));
        if (savedWishlist) setWishlist(JSON.parse(savedWishlist));
      } catch { /* Ignore corrupted local cache; the customer can continue with an empty bag. */ }
      finally { setLocalStateReady(true); }
    })();
  }, []);

  useEffect(() => {
    if (!localStateReady) return;
    AsyncStorage.multiSet([['belika:cart:v1', JSON.stringify(cart)], ['belika:wishlist:v1', JSON.stringify(wishlist)]]).catch(() => undefined);
  }, [cart, wishlist, localStateReady]);
  const visibleProducts = useMemo(() => products.filter(p => {
    const inDepartment = department === 'All' || p.department === department;
    const term = query.trim().toLowerCase();
    const matches = !term || [p.name, p.nameAm, p.category, p.brand].some(v => v?.toLowerCase().includes(term));
    const publicProduct = p.status !== 'draft' && (p.approvalStatus ?? 'approved') === 'approved';
    return inDepartment && matches && publicProduct;
  }), [products, department, query]);

  const cartCount = Object.values(cart).reduce((sum, count) => sum + count, 0);
  const cartTotal = products.reduce((sum, p) => sum + p.price * (cart[p.id] || 0), 0);
  const toggleWishlist = (id: string) => setWishlist(current => current.includes(id) ? current.filter(x => x !== id) : [...current, id]);
  const addToCart = (id: string) => setCart(current => ({ ...current, [id]: (current[id] || 0) + 1 }));

  const displayed = screen === 'wishlist'
    ? products.filter(p => wishlist.includes(p.id))
    : screen === 'cart'
      ? products.filter(p => (cart[p.id] || 0) > 0)
      : visibleProducts;

  const placeOrder = async () => {
    if (!token || !user) { setOrderMessage('Please sign in before placing an order.'); setScreen('account'); return; }
    if (!checkoutName.trim() || !checkoutPhone.trim() || !checkoutAddress.trim()) { setOrderMessage('Enter your name, phone number and delivery address.'); return; }
    const cartProducts = products.filter(p => (cart[p.id] || 0) > 0);
    const unavailable = cartProducts.find(p => (p.variants || []).length > 0 && !(p.variants || []).some(v => Number(v.stock || 0) >= cart[p.id]));
    if (unavailable) { setOrderMessage('Insufficient available variant stock for ' + unavailable.name + '. Reduce the quantity or choose another item.'); return; }
    const items = cartProducts.map(p => { const qty = cart[p.id]; const variant = (p.variants || []).find(v => Number(v.stock || 0) >= qty); return { productId: p.id, quantity: qty, size: variant?.size || 'Standard', color: variant?.color || 'Default', ...(variant?.id ? { variantId: variant.id } : {}) }; });
    if (!items.length) { setOrderMessage('Your bag is empty.'); return; }
    setOrderBusy(true); setOrderMessage('');
    try {
      const response = await fetch(API_BASE + '/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, 'Idempotency-Key': 'belika-mobile-' + Date.now() },
        body: JSON.stringify({ customerName: checkoutName.trim(), customerPhone: checkoutPhone.trim(), deliveryCity: 'Addis Ababa', deliveryAddress: checkoutAddress.trim(), fulfillment: 'delivery', paymentMethod: 'cod', department: cartProducts[0]?.department || 'Women', items }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.order) throw new Error(payload.error || 'Order could not be placed.');
      setCart({}); setOrderMessage('Order received: ' + payload.order.id + '. The store will contact you to confirm delivery.');
    } catch (e) { setOrderMessage(e instanceof Error ? e.message : 'Could not place the order.'); }
    finally { setOrderBusy(false); }
  };
  const openProduct = (product: Product) => { setSelected(product); setScreen('product'); };
  const title = screen === 'wishlist' ? 'Your wishlist' : screen === 'cart' ? 'Your bag' : 'Discover Belika';

  const ProductCard = ({ item }: { item: Product }) => (
    <View style={styles.card}>
      <Pressable onPress={() => openProduct(item)} accessibilityRole="button">
        <View style={styles.productImage}>
          {imageFor(item) ? <Image source={{ uri: imageFor(item) }} style={styles.image} resizeMode="cover" /> : <Text style={styles.imageFallback}>BELIKA</Text>}
          {!!item.badge && <Text style={styles.badge}>{item.badge}</Text>}
        </View>
        <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
        <Text style={styles.price}>{money(item.price)}</Text>
      </Pressable>
      <View style={styles.cardActions}>
        <Pressable onPress={() => toggleWishlist(item.id)} style={styles.smallButton}>
          <Text style={styles.smallButtonText}>{wishlist.includes(item.id) ? '♥ Saved' : '♡ Save'}</Text>
        </Pressable>
        <Pressable onPress={() => addToCart(item.id)} style={styles.addButton}>
          <Text style={styles.addButtonText}>Add +</Text>
        </Pressable>
      </View>
      {screen === 'cart' && <Text style={styles.quantity}>Quantity: {cart[item.id] || 0}</Text>}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#FAF8F5" />
      <View style={styles.header}>
        <View>
          <Text style={styles.wordmark}>BELIKA</Text>
          <Text style={styles.tagline}>STYLE THAT SPEAKS</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable onPress={() => setScreen('account')} style={styles.headerButton}><Text style={styles.headerIcon}>{user ? 'Account' : 'Sign in'}</Text></Pressable>
          <Pressable onPress={() => setScreen('wishlist')} style={styles.headerButton}><Text style={styles.headerIcon}>♡</Text></Pressable>
          <Pressable onPress={() => setScreen('cart')} style={styles.headerButton}><Text style={styles.headerIcon}>Bag {cartCount}</Text></Pressable>
        </View>
      </View>

      {screen === 'account' ? (
        <View style={styles.account}>
          <Text style={styles.detailName}>Your Belika account</Text>
          {user ? (
            <>
              <Text style={styles.accountName}>{user.name}</Text>
              <Text style={styles.detailMeta}>{user.phone || user.email || user.identifier || ''}</Text>
              <Text style={styles.muted}>Signed in to your Belika Store account.</Text>
              <Pressable style={styles.primaryButton} onPress={signOut}><Text style={styles.primaryButtonText}>SIGN OUT</Text></Pressable>
            </>
          ) : (
            <>
              <Text style={styles.muted}>Sign in with your Belika phone number, username or email.</Text>
              <TextInput value={loginIdentifier} onChangeText={setLoginIdentifier} autoCapitalize="none" placeholder="Phone, username or email" placeholderTextColor="#8A8580" style={styles.formInput} />
              <TextInput value={loginPassword} onChangeText={setLoginPassword} secureTextEntry placeholder="Password or PIN" placeholderTextColor="#8A8580" style={styles.formInput} />
              {!!authError && <Text style={styles.error}>{authError}</Text>}
              <Pressable style={styles.primaryButton} onPress={signIn} disabled={authBusy}><Text style={styles.primaryButtonText}>{authBusy ? 'SIGNING IN…' : 'SIGN IN'}</Text></Pressable>
              <Text style={styles.muted}>Customer registration and OTP verification are not yet connected in this native screen.</Text>
            </>
          )}
        </View>
      ) : screen === 'product' && selected ? (
        <View style={styles.detail}>
          <Pressable onPress={() => setScreen('shop')}><Text style={styles.back}>‹  Back to shop</Text></Pressable>
          {imageFor(selected) ? <Image source={{ uri: imageFor(selected) }} style={styles.detailImage} resizeMode="cover" /> : null}
          <Text style={styles.detailName}>{selected.name}</Text>
          <Text style={styles.detailPrice}>{money(selected.price)}</Text>
          <Text style={styles.detailMeta}>{selected.department}  ·  {selected.category || 'Fashion'}</Text>
          <Pressable style={styles.primaryButton} onPress={() => addToCart(selected.id)}><Text style={styles.primaryButtonText}>ADD TO BAG</Text></Pressable>
          <Pressable style={styles.secondaryButton} onPress={() => toggleWishlist(selected.id)}><Text style={styles.secondaryButtonText}>{wishlist.includes(selected.id) ? 'Remove from wishlist' : 'Save to wishlist'}</Text></Pressable>
        </View>
      ) : (
        <>
          <View style={styles.hero}>
            <Text style={styles.eyebrow}>THE BELIKA EDIT</Text>
            <Text style={styles.heroTitle}>{screen === 'shop' ? 'Find your next favourite.' : title}</Text>
            <Text style={styles.heroCopy}>Explore fashion for every moment.</Text>
          </View>
          {screen === 'shop' && (
            <>
              <TextInput value={query} onChangeText={setQuery} placeholder="Search styles, brands and categories" placeholderTextColor="#8A8580" style={styles.search} returnKeyType="search" />
              <View style={styles.departments}>
                {DEPARTMENTS.map(d => <Pressable key={d} onPress={() => setDepartment(d)} style={[styles.department, department === d && styles.departmentActive]}><Text style={[styles.departmentText, department === d && styles.departmentTextActive]}>{d}</Text></Pressable>)}
              </View>
            </>
          )}
          {loading ? <View style={styles.center}><ActivityIndicator size="large" color="#B87950" /><Text style={styles.muted}>Loading the latest collection…</Text></View> :
            error ? <View style={styles.center}><Text style={styles.error}>{error}</Text><Pressable onPress={loadProducts} style={styles.primaryButton}><Text style={styles.primaryButtonText}>TRY AGAIN</Text></Pressable></View> :
            <FlatList
              key={screen}
              data={displayed}
              keyExtractor={item => item.id}
              numColumns={2}
              contentContainerStyle={styles.grid}
              columnWrapperStyle={styles.gridRow}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadProducts(); }} />}
              ListEmptyComponent={<Text style={styles.empty}>Nothing here yet. Explore the collection.</Text>}
              renderItem={({ item }) => <ProductCard item={item} />}
              ListFooterComponent={screen === 'cart' ? <View style={styles.total}>
                <Text style={styles.totalLabel}>Bag subtotal</Text>
                <Text style={styles.totalPrice}>{money(cartTotal)}</Text>
                <TextInput value={checkoutName} onChangeText={setCheckoutName} placeholder="Full name" placeholderTextColor="#8A8580" style={styles.formInput} />
                <TextInput value={checkoutPhone} onChangeText={setCheckoutPhone} keyboardType="phone-pad" placeholder="Phone number" placeholderTextColor="#8A8580" style={styles.formInput} />
                <TextInput value={checkoutAddress} onChangeText={setCheckoutAddress} placeholder="Delivery address in Addis Ababa" placeholderTextColor="#8A8580" style={styles.formInput} />
                {!!orderMessage && <Text style={styles.orderMessage}>{orderMessage}</Text>}
                <Pressable style={styles.primaryButton} onPress={placeOrder} disabled={orderBusy || cartCount === 0}><Text style={styles.primaryButtonText}>{orderBusy ? 'PLACING ORDER…' : 'PLACE CASH-ON-DELIVERY ORDER'}</Text></Pressable>
                <Text style={styles.muted}>Prices and stock are rechecked by the store server. Chapa and bank-transfer checkout are not enabled in this native screen yet.</Text>
              </View> : null}
            />
          }
        </>
      )}

      <View style={styles.bottomNav}>
        <Pressable onPress={() => setScreen('shop')} style={styles.navItem}><Text style={screen === 'shop' ? styles.navActive : styles.navText}>⌂  Shop</Text></Pressable>
        <Pressable onPress={() => setScreen('wishlist')} style={styles.navItem}><Text style={screen === 'wishlist' ? styles.navActive : styles.navText}>♡  Saved</Text></Pressable>
        <Pressable onPress={() => setScreen('cart')} style={styles.navItem}><Text style={screen === 'cart' ? styles.navActive : styles.navText}>▢  Bag ({cartCount})</Text></Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAF8F5' },
  header: { paddingHorizontal: 20, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#E9E2D9' },
  wordmark: { color: '#24242C', fontSize: 25, fontWeight: '900', letterSpacing: 4 },
  tagline: { color: '#9B806C', fontSize: 8, letterSpacing: 2.5, marginTop: 2 },
  headerActions: { flexDirection: 'row', gap: 8 },
  headerButton: { paddingHorizontal: 13, paddingVertical: 9, borderWidth: 1, borderColor: '#DED5CB', borderRadius: 24 },
  headerIcon: { color: '#29262A', fontSize: 14, fontWeight: '700' },
  hero: { paddingHorizontal: 22, paddingTop: 26, paddingBottom: 20, backgroundColor: '#F1E9DF' },
  eyebrow: { color: '#A66E48', fontSize: 10, letterSpacing: 2.5, fontWeight: '800' },
  heroTitle: { color: '#29262A', fontSize: 27, lineHeight: 33, fontWeight: '800', marginTop: 8, maxWidth: 300 },
  heroCopy: { color: '#756A62', fontSize: 13, marginTop: 7 },
  search: { marginHorizontal: 18, marginTop: 16, marginBottom: 12, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 1, borderColor: '#DED5CB', borderRadius: 10, color: '#29262A', backgroundColor: '#FFFDFC', fontSize: 14 },
  departments: { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 14, gap: 8 },
  department: { borderWidth: 1, borderColor: '#DCD2C8', borderRadius: 22, paddingHorizontal: 17, paddingVertical: 8 },
  departmentActive: { backgroundColor: '#29262A', borderColor: '#29262A' },
  departmentText: { color: '#5F5751', fontSize: 12, fontWeight: '600' },
  departmentTextActive: { color: '#FFFFFF' },
  grid: { paddingHorizontal: 13, paddingBottom: 22 },
  gridRow: { gap: 10 },
  card: { flex: 1, marginBottom: 14, backgroundColor: '#FFFDFC', borderRadius: 12, padding: 8, borderWidth: 1, borderColor: '#EEE7E0' },
  productImage: { height: 180, backgroundColor: '#F0ECE7', borderRadius: 8, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  image: { width: '100%', height: '100%' },
  imageFallback: { color: '#B87950', fontWeight: '900', letterSpacing: 3 },
  badge: { position: 'absolute', left: 7, top: 7, backgroundColor: '#29262A', color: '#FFFFFF', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 4, fontSize: 9, overflow: 'hidden' },
  productName: { color: '#29262A', fontSize: 13, fontWeight: '700', marginTop: 9, minHeight: 34 },
  price: { color: '#9A5D39', fontSize: 13, fontWeight: '800', marginTop: 4 },
  cardActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 9, gap: 5 },
  smallButton: { paddingVertical: 8, paddingHorizontal: 7 },
  smallButtonText: { color: '#665A51', fontSize: 11, fontWeight: '700' },
  addButton: { backgroundColor: '#29262A', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 6 },
  addButtonText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  quantity: { color: '#76695F', fontSize: 11, marginTop: 5 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 14 },
  muted: { color: '#81766D', fontSize: 12, lineHeight: 18, marginTop: 8 },
  error: { color: '#A33C32', textAlign: 'center', fontSize: 14 },
  empty: { textAlign: 'center', color: '#81766D', padding: 40, flex: 1 },
  bottomNav: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#E9E2D9', backgroundColor: '#FFFDFC', paddingVertical: 11, paddingBottom: 15 },
  navItem: { flex: 1, alignItems: 'center' },
  navText: { color: '#81766D', fontSize: 12, fontWeight: '600' },
  navActive: { color: '#9A5D39', fontSize: 12, fontWeight: '900' },
  detail: { flex: 1, padding: 20 },
  account: { flex: 1, padding: 22, gap: 12 },
  accountName: { color: '#29262A', fontSize: 18, fontWeight: '800', marginTop: 18 },
  formInput: { borderWidth: 1, borderColor: '#DED5CB', borderRadius: 9, padding: 13, color: '#29262A', backgroundColor: '#FFFDFC', fontSize: 14, marginTop: 10 },
  back: { color: '#8D6247', fontWeight: '700', marginBottom: 16 },
  detailImage: { width: '100%', height: 340, backgroundColor: '#EEE7E0', borderRadius: 12 },
  detailName: { color: '#29262A', fontSize: 23, fontWeight: '800', marginTop: 18 },
  detailPrice: { color: '#9A5D39', fontSize: 20, fontWeight: '800', marginTop: 8 },
  detailMeta: { color: '#81766D', fontSize: 13, marginTop: 8 },
  primaryButton: { backgroundColor: '#29262A', padding: 15, borderRadius: 8, alignItems: 'center', marginTop: 18 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  secondaryButton: { borderWidth: 1, borderColor: '#CDBFB1', padding: 14, borderRadius: 8, alignItems: 'center', marginTop: 9 },
  secondaryButtonText: { color: '#55483E', fontSize: 13, fontWeight: '700' },
  total: { padding: 18, backgroundColor: '#F1E9DF', borderRadius: 12, marginVertical: 12 },
  orderMessage: { color: '#8A4C2C', fontSize: 13, lineHeight: 19, marginTop: 10 },
  totalLabel: { color: '#5F5751', fontSize: 13 },
  totalPrice: { color: '#29262A', fontSize: 22, fontWeight: '900', marginTop: 5 },
});
