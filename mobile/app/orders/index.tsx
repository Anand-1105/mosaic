import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { AppText, Button, Card, Chip, ScreenContainer } from '../../src/components/ui';
import {
  createNewOrder,
  getStoredOrders,
  type Order,
  type OrderItem,
} from '../../src/services/ordersStorage';
import { Radii, Shadows, Spacing, Typography, useTheme } from '../../src/theme';

export default function OrdersScreen() {
  const { theme } = useTheme();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Reorder & Checkout Modal State
  const [checkoutModalVisible, setCheckoutModalVisible] = useState<boolean>(false);
  const [checkoutItem, setCheckoutItem] = useState<OrderItem | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [deliveryAddress, setDeliveryAddress] = useState<string>(
    'Flat 402, Green Glen Heights, Bellandur, Bengaluru 560103'
  );
  const [selectedPayment, setSelectedPayment] = useState<
    'UPI' | 'Credit / Debit Card' | 'NetBanking' | 'Cash on Delivery'
  >('UPI');
  const [upiId, setUpiId] = useState<string>('anand@okhdfcbank');
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [orderSuccessModalVisible, setOrderSuccessModalVisible] = useState<boolean>(false);
  const [lastPlacedOrder, setLastPlacedOrder] = useState<Order | null>(null);

  useEffect(() => {
    void loadOrders();
  }, []);

  const loadOrders = async () => {
    setIsLoading(true);
    try {
      const data = await getStoredOrders();
      setOrders(data);
    } catch {
      // Fallback
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenReorder = (item: OrderItem) => {
    setCheckoutItem(item);
    setQuantity(1);
    setCheckoutModalVisible(true);
  };

  const handleConfirmPayment = async () => {
    if (!checkoutItem || isProcessingPayment) return;
    setIsProcessingPayment(true);

    // Simulate payment gateway delay (1.5 seconds)
    await new Promise((r) => setTimeout(r, 1400));

    try {
      const totalAmount = checkoutItem.price_inr * quantity;
      const placed = await createNewOrder({
        total_inr: totalAmount,
        delivery_status: 'confirmed',
        delivery_address: deliveryAddress.trim() || 'Default Address, Bengaluru',
        payment_method: selectedPayment,
        items: [
          {
            ...checkoutItem,
            quantity,
          },
        ],
      });

      setLastPlacedOrder(placed);
      setCheckoutModalVisible(false);
      setOrderSuccessModalVisible(true);
      await loadOrders();
    } catch (err: any) {
      Alert.alert('Payment Failed', err?.message || 'Could not process transaction.');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  return (
    <ScreenContainer mode="themed" padded={false}>
      {/* Top Header */}
      <View style={[styles.header, { borderBottomColor: theme.colors.borderSubtle }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: theme.colors.surfaceMuted }]}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={20} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <View>
          <AppText variant="h3">Purchase History</AppText>
          <AppText variant="micro" tone="secondary">
            Verified orders & 1-tap wellness reorders
          </AppText>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={theme.colors.accent} />
          <AppText variant="caption" tone="secondary" style={{ marginTop: Spacing.sm }}>
            Loading your order records...
          </AppText>
        </View>
      ) : orders.length === 0 ? (
        <View style={styles.centerBox}>
          <Ionicons name="bag-handle-outline" size={48} color={theme.colors.textMuted} />
          <AppText variant="title" style={{ marginTop: Spacing.md }}>
            No Orders Yet
          </AppText>
          <AppText variant="body" tone="secondary" style={{ textAlign: 'center', marginTop: 4 }}>
            Explore our curated catalogue across Man Matters, Be Bodywise, and Little Joys to start your ritual.
          </AppText>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollList} showsVerticalScrollIndicator={false}>
          {orders.map((order) => (
            <Card key={order.id} elevated style={styles.orderCard}>
              {/* Order Meta Header */}
              <View style={styles.orderHeaderRow}>
                <View>
                  <AppText variant="caption" style={{ fontWeight: '700', letterSpacing: 0.5 }}>
                    {order.order_number}
                  </AppText>
                  <AppText variant="micro" tone="secondary">
                    Placed on {new Date(order.created_at).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </AppText>
                </View>
                <View style={[
                  styles.statusPill,
                  {
                    backgroundColor:
                      order.delivery_status === 'delivered'
                        ? 'rgba(46, 125, 50, 0.15)'
                        : 'rgba(239, 161, 110, 0.15)',
                  },
                ]}>
                  <Ionicons
                    name={order.delivery_status === 'delivered' ? 'checkmark-circle' : 'time'}
                    size={13}
                    color={order.delivery_status === 'delivered' ? '#4CAF50' : theme.colors.accent}
                  />
                  <AppText
                    variant="micro"
                    style={{
                      color: order.delivery_status === 'delivered' ? '#4CAF50' : theme.colors.accent,
                      fontWeight: '700',
                      textTransform: 'uppercase',
                    }}
                  >
                    {order.delivery_status === 'delivered' ? 'Delivered' : 'Order Placed'}
                  </AppText>
                </View>
              </View>

              {/* Order Items */}
              <View style={styles.itemsList}>
                {order.items.map((item) => (
                  <View key={item.id} style={styles.itemRow}>
                    <View style={styles.itemInfo}>
                      <View style={styles.brandTag}>
                        <AppText variant="micro" tone="accent" style={{ fontWeight: '700' }}>
                          {item.brand_name.toUpperCase()}
                        </AppText>
                      </View>
                      <AppText variant="title" style={{ marginTop: 2 }}>
                        {item.product_name}
                      </AppText>
                      <AppText variant="caption" tone="secondary">
                        Qty: {item.quantity} · ₹{item.price_inr} each
                      </AppText>
                      {item.dosage_guide && (
                        <AppText variant="micro" tone="secondary" style={{ fontStyle: 'italic', marginTop: 2 }}>
                          Dosage: {item.dosage_guide}
                        </AppText>
                      )}
                    </View>

                    {/* Reorder Button */}
                    <View style={styles.reorderBtnCol}>
                      <Button
                        label="Reorder"
                        variant="secondary"
                        onPress={() => handleOpenReorder(item)}
                        style={{ paddingVertical: 6, paddingHorizontal: 12 }}
                      />
                    </View>
                  </View>
                ))}
              </View>

              {/* Order Footer */}
              <View style={[styles.orderFooter, { borderTopColor: theme.colors.borderSubtle }]}>
                <View>
                  <AppText variant="micro" tone="secondary">Paid via {order.payment_method}</AppText>
                  <AppText variant="micro" tone="secondary" numberOfLines={1} style={{ maxWidth: 220 }}>
                    {order.delivery_address}
                  </AppText>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <AppText variant="micro" tone="secondary">Total Amount</AppText>
                  <AppText variant="title" style={{ fontWeight: '800', color: theme.colors.accent }}>
                    ₹{order.total_inr}
                  </AppText>
                </View>
              </View>
            </Card>
          ))}
        </ScrollView>
      )}

      {/* Checkout & Payment Gateway Modal */}
      {checkoutItem && (
        <Modal
          visible={checkoutModalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => (!isProcessingPayment ? setCheckoutModalVisible(false) : undefined)}
        >
          <View style={styles.modalBackdrop}>
            <Card style={styles.checkoutCard} elevated>
              <View style={styles.checkoutHeader}>
                <View>
                  <AppText variant="h3">Checkout & Reorder</AppText>
                  <AppText variant="caption" tone="secondary">
                    Secure 1-Click Order Confirmation
                  </AppText>
                </View>
                {!isProcessingPayment && (
                  <TouchableOpacity
                    onPress={() => setCheckoutModalVisible(false)}
                    style={styles.closeModalBtn}
                  >
                    <Ionicons name="close" size={20} color={theme.colors.textPrimary} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Selected Item Summary */}
              <View style={[styles.productSummaryBox, { backgroundColor: theme.colors.surfaceMuted }]}>
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" tone="accent" style={{ fontWeight: '700' }}>
                    {checkoutItem.brand_name.toUpperCase()}
                  </AppText>
                  <AppText variant="title" style={{ marginTop: 2 }}>
                    {checkoutItem.product_name}
                  </AppText>
                  <AppText variant="title" style={{ marginTop: 4, fontWeight: '800' }}>
                    ₹{checkoutItem.price_inr}
                  </AppText>
                </View>

                {/* Quantity Selector */}
                <View style={styles.qtyControlRow}>
                  <TouchableOpacity
                    onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1 || isProcessingPayment}
                    style={[styles.qtyBtn, { opacity: quantity <= 1 ? 0.4 : 1 }]}
                  >
                    <Ionicons name="remove" size={16} color={theme.colors.textPrimary} />
                  </TouchableOpacity>
                  <AppText variant="title" style={{ paddingHorizontal: 10 }}>
                    {quantity}
                  </AppText>
                  <TouchableOpacity
                    onPress={() => setQuantity((q) => Math.min(10, q + 1))}
                    disabled={isProcessingPayment}
                    style={styles.qtyBtn}
                  >
                    <Ionicons name="add" size={16} color={theme.colors.textPrimary} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Delivery Address */}
              <View style={styles.formSection}>
                <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                  DELIVERY ADDRESS
                </AppText>
                <TextInput
                  value={deliveryAddress}
                  onChangeText={setDeliveryAddress}
                  editable={!isProcessingPayment}
                  multiline
                  style={[
                    styles.inputField,
                    {
                      color: theme.colors.textPrimary,
                      borderColor: theme.colors.borderSubtle,
                      backgroundColor: theme.colors.surfaceMuted,
                    },
                  ]}
                />
              </View>

              {/* Payment Gateway Options */}
              <View style={styles.formSection}>
                <AppText variant="caption" tone="secondary" style={{ fontWeight: '700' }}>
                  PAYMENT METHOD
                </AppText>
                <View style={styles.paymentOptionsRow}>
                  {(['UPI', 'Credit / Debit Card', 'Cash on Delivery'] as const).map((method) => {
                    const active = selectedPayment === method;
                    return (
                      <Pressable
                        key={method}
                        onPress={() => setSelectedPayment(method)}
                        style={[
                          styles.paymentPill,
                          {
                            borderColor: active ? theme.colors.accent : theme.colors.borderSubtle,
                            backgroundColor: active ? 'rgba(239, 161, 110, 0.12)' : theme.colors.surfaceMuted,
                          },
                        ]}
                      >
                        <Ionicons
                          name={
                            method === 'UPI'
                              ? 'flash'
                              : method === 'Credit / Debit Card'
                              ? 'card'
                              : 'cash'
                          }
                          size={14}
                          color={active ? theme.colors.accent : theme.colors.textMuted}
                        />
                        <AppText
                          variant="caption"
                          style={{
                            fontWeight: active ? '700' : '500',
                            color: active ? theme.colors.accent : theme.colors.textPrimary,
                          }}
                        >
                          {method}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                {selectedPayment === 'UPI' && (
                  <View style={{ marginTop: 8 }}>
                    <AppText variant="micro" tone="secondary">Enter VPA / UPI ID</AppText>
                    <TextInput
                      value={upiId}
                      onChangeText={setUpiId}
                      editable={!isProcessingPayment}
                      placeholder="e.g. yourname@okhdfcbank"
                      style={[
                        styles.inputField,
                        {
                          marginTop: 4,
                          color: theme.colors.textPrimary,
                          borderColor: theme.colors.borderSubtle,
                          backgroundColor: theme.colors.surfaceMuted,
                        },
                      ]}
                    />
                  </View>
                )}
              </View>

              {/* Order Total & Pay Button */}
              <View style={[styles.checkoutBottomRow, { borderTopColor: theme.colors.borderSubtle }]}>
                <View>
                  <AppText variant="micro" tone="secondary">FINAL PAYABLE</AppText>
                  <AppText variant="h2" style={{ color: theme.colors.accent, fontWeight: '800' }}>
                    ₹{checkoutItem.price_inr * quantity}
                  </AppText>
                </View>

                <View style={{ width: 170 }}>
                  <Button
                    label={isProcessingPayment ? 'Processing...' : `Pay ₹${checkoutItem.price_inr * quantity}`}
                    loading={isProcessingPayment}
                    variant="primary"
                    onPress={() => void handleConfirmPayment()}
                  />
                </View>
              </View>
            </Card>
          </View>
        </Modal>
      )}

      {/* Order Success Modal */}
      {lastPlacedOrder && (
        <Modal visible={orderSuccessModalVisible} transparent animationType="fade">
          <View style={styles.modalBackdrop}>
            <Card style={styles.successCard} elevated>
              <View style={styles.successIconCircle}>
                <Ionicons name="checkmark-done" size={32} color="#FFF" />
              </View>
              <AppText variant="h2" style={{ textAlign: 'center' }}>
                Order Confirmed!
              </AppText>
              <AppText variant="caption" tone="accent" style={{ textAlign: 'center', fontWeight: '700' }}>
                Order #{lastPlacedOrder.order_number}
              </AppText>
              <AppText variant="body" tone="secondary" style={{ textAlign: 'center', marginTop: 4 }}>
                Your wellness reorder has been successfully processed via {lastPlacedOrder.payment_method}. We've dispatched your order notification.
              </AppText>

              <View style={{ width: '100%', marginTop: Spacing.md }}>
                <Button
                  label="Done"
                  variant="primary"
                  onPress={() => {
                    setOrderSuccessModalVisible(false);
                    setLastPlacedOrder(null);
                  }}
                />
              </View>
            </Card>
          </View>
        </Modal>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  scrollList: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: 110,
  },
  orderCard: {
    padding: Spacing.md,
    gap: Spacing.sm,
    borderRadius: 16,
  },
  orderHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  itemsList: {
    gap: Spacing.sm,
    marginVertical: 4,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemInfo: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  brandTag: {
    alignSelf: 'flex-start',
  },
  reorderBtnCol: {
    width: 95,
  },
  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    borderTopWidth: 1,
    paddingTop: Spacing.sm,
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  checkoutCard: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 20,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  checkoutHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  closeModalBtn: {
    padding: 4,
  },
  productSummaryBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: 12,
  },
  qtyControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(128, 128, 128, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  formSection: {
    gap: 6,
  },
  inputField: {
    borderWidth: 1,
    borderRadius: 10,
    padding: Spacing.sm,
    fontSize: 14,
  },
  paymentOptionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  paymentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  checkoutBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: Spacing.md,
    marginTop: Spacing.xs,
  },
  successCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  successIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
});
