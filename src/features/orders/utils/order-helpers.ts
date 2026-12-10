import { formatTHB } from "@/lib/format";
import {
  formatFulfillmentStatus,
  formatOrderType,
  formatPaymentStatus,
  type Order,
  type OrderItem,
} from "@/features/orders/types";

export interface ParsedThaiAddress {
  customer_name: string;
  customer_phone: string;
  shipping_address: string;
}

// จัดรูปแบบเบอร์โทรศัพท์ไทยให้อ่านง่าย เช่น 081-234-5678 หรือ 02-123-4567
function formatThaiPhoneDigits(digits: string): string {
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 9) {
    return `${digits.slice(0, 2)}-${digits.slice(2, 5)}-${digits.slice(5)}`;
  }
  return digits;
}

// ตัดคำนำหน้าป้ายข้อมูลที่ลูกค้าชอบพิมพ์ติดมา เช่น "ชื่อ:", "ผู้รับ -", "ที่อยู่:"
function stripFieldLabel(text: string): string {
  return text
    .replace(
      /^(?:ชื่อ(?:-สกุล|\s*นามสกุล)?|ผู้รับ|ลูกค้า|ที่อยู่(?:จัดส่ง)?|จัดส่งที่|ส่งที่|ที่อยู่ส่งของ|เบอร์(?:โทร(?:ศัพท์)?)?|โทร(?:ศัพท์)?|Tel\.?|Phone|Name|Address)\s*[:：\-]?\s*/i,
      ""
    )
    .trim();
}

// แกะข้อความที่อยู่ก้อนเดียวที่ก๊อปมาจากแชต LINE / Facebook เป็น ชื่อ, เบอร์โทร และที่อยู่จัดส่ง
export function parseThaiAddress(rawText: string): ParsedThaiAddress {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return { customer_name: "", customer_phone: "", shipping_address: "" };
  }

  // 1. ค้นหาเบอร์โทรไทย (รองรับ 0xx-xxx-xxxx, 0xxxxxxxxx, 02-xxx-xxxx และ +66)
  let customerPhone = "";
  let textWithoutPhone = normalized;

  const phoneRegex =
    /(?:(?:เบอร์(?:โทร(?:ศัพท์)?)?|โทร(?:ศัพท์)?|Tel\.?|Phone)\s*[:：\-]?\s*)?(\+?66|0)[-\s.]?(\d{1,2})[-\s.]?(\d{3})[-\s.]?(\d{3,4})/i;
  const phoneMatch = normalized.match(phoneRegex);

  if (phoneMatch) {
    const rawDigits = `${phoneMatch[1]}${phoneMatch[2]}${phoneMatch[3]}${phoneMatch[4]}`.replace(
      /\D/g,
      ""
    );
    const localDigits = rawDigits.startsWith("66")
      ? `0${rawDigits.slice(2)}`
      : rawDigits;
    if (localDigits.length === 9 || localDigits.length === 10) {
      customerPhone = formatThaiPhoneDigits(localDigits);
      textWithoutPhone = normalized.replace(phoneMatch[0], " ").trim();
    }
  }

  // แยกเป็นบรรทัดและกรองบรรทัดว่างหรือคำนำหน้าเบอร์โทรที่ค้างอยู่
  const lines = textWithoutPhone
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => {
      if (!line) return false;
      // ตัดบรรทัดที่มีแค่คำว่า "โทร" หรือ "เบอร์โทร:" หลังดึงเบอร์ออกไปแล้ว
      if (
        /^(?:เบอร์(?:โทร(?:ศัพท์)?)?|โทร(?:ศัพท์)?|Tel\.?|Phone)\s*[:：\-]?$/i.test(
          line
        )
      ) {
        return false;
      }
      return true;
    });

  if (lines.length === 0) {
    return {
      customer_name: "",
      customer_phone: customerPhone,
      shipping_address: "",
    };
  }

  // 2. กรณีมีหลายบรรทัด
  if (lines.length >= 2) {
    // หาบรรทัดที่มีป้ายชื่อชัดเจนก่อน
    const explicitNameIdx = lines.findIndex((line) =>
      /^(?:ชื่อ(?:-สกุล|\s*นามสกุล)?|ผู้รับ|ลูกค้า|Name)\s*[:：\-]?/i.test(line)
    );

    const addressStartPattern =
      /^(?:ที่อยู่|จัดส่ง|ส่งที่|บ้านเลขที่|เลขที่|หมู่|ม\.|ซอย|ซ\.|ถนน|ถ\.|ต\.|ตำบล|อ\.|อำเภอ|จ\.|จังหวัด|แขวง|เขต|\d+\/?\d*)/i;

    let nameIdx = explicitNameIdx;
    if (nameIdx === -1) {
      nameIdx = lines.findIndex((line) => !addressStartPattern.test(line));
    }
    if (nameIdx === -1) {
      nameIdx = 0;
    }

    const customerName = stripFieldLabel(lines[nameIdx]);
    const addressLines = lines
      .filter((_, idx) => idx !== nameIdx)
      .map((line) => stripFieldLabel(line))
      .filter(Boolean);

    return {
      customer_name: customerName,
      customer_phone: customerPhone,
      shipping_address: addressLines.join(" ").replace(/\s+/g, " ").trim(),
    };
  }

  // 3. กรณีพิมพ์รวมมาในบรรทัดเดียว เช่น "คุณสมชาย ใจดี 123/4 ซ.ลาดพร้าว กทม 10230"
  const singleLine = lines[0];
  const splitMatch = singleLine.match(
    /(?:^|\s)((?:ที่อยู่|บ้านเลขที่|เลขที่|หมู่บ้าน|คอนโด|อาคาร|ตึก|หอพัก|ห้อง|ซ\.|ซอย|ถ\.|ถนน|ม\.|หมู่)\s*.*|\d+(?:\/\d+)?\s+.*)$/i
  );

  if (splitMatch && splitMatch.index !== undefined && splitMatch.index > 0) {
    const rawName = singleLine.slice(0, splitMatch.index).trim();
    const rawAddress = splitMatch[1].trim();
    return {
      customer_name: stripFieldLabel(rawName),
      customer_phone: customerPhone,
      shipping_address: stripFieldLabel(rawAddress),
    };
  }

  // ถ้าแยกไม่ได้ชัดเจน ให้แยกคำชุดแรก (ชื่อ-นามสกุล) ออกจากที่เหลือ
  const cleaned = stripFieldLabel(singleLine);
  return {
    customer_name: cleaned,
    customer_phone: customerPhone,
    shipping_address: "",
  };
}

// ดึงข้อความแสดงตัวเลือกสินค้าของ OrderItem
export function formatOrderItemVariantLabel(item: OrderItem): string {
  if (item.variant_label_snapshot && item.variant_label_snapshot.trim()) {
    return item.variant_label_snapshot.trim();
  }
  const attrs = item.variant_attributes_snapshot;
  if (attrs && Object.keys(attrs).length > 0) {
    return Object.entries(attrs)
      .filter(([k, v]) => k.trim() !== "" && String(v).trim() !== "")
      .map(([k, v]) => `${k}: ${v}`)
      .join(" / ");
  }
  return "";
}

export interface ShopBillingInfo {
  name?: string | null;
  shop_phone?: string | null;
  shop_address?: string | null;
  bank_name?: string | null;
  bank_account_name?: string | null;
  bank_account_number?: string | null;
  promptpay_id?: string | null;
}

// สร้างข้อความสรุปยอดบิลแบบเป็นระเบียบ ไม่มี Emoji สำหรับกดคัดลอกส่งลูกค้าทางแชต
export function buildOrderSummaryText(
  order: Order,
  shop?: string | ShopBillingInfo | null
): string {
  const shopInfo: ShopBillingInfo =
    typeof shop === "string" ? { name: shop } : (shop ?? {});

  const lines: string[] = [];
  const headerShop = shopInfo.name?.trim()
    ? `ร้าน ${shopInfo.name.trim()}`
    : "สรุปรายการสั่งซื้อ";
  const orderTypeInfo = formatOrderType(order.order_type);
  const paymentInfo = formatPaymentStatus(order.payment_status);
  const fulfillmentInfo = formatFulfillmentStatus(order.fulfillment_status);

  lines.push(headerShop);
  lines.push(`สรุปยอดคำสั่งซื้อเลขที่ ${order.order_number} (${orderTypeInfo.label})`);
  lines.push("--------------------------------");
  lines.push(`ลูกค้า: ${order.customer_name}`);
  if (order.customer_phone) {
    lines.push(`เบอร์โทร: ${order.customer_phone}`);
  }
  if (order.shipping_address) {
    lines.push(`ที่อยู่จัดส่ง: ${order.shipping_address}`);
  }

  lines.push("");
  lines.push("รายการสินค้า:");
  const items = order.items ?? [];
  items.forEach((item, index) => {
    const variantLabel = formatOrderItemVariantLabel(item);
    const title = variantLabel
      ? `${item.product_name_snapshot} (${variantLabel})`
      : item.product_name_snapshot;
    const lineTotal = item.unit_price * item.quantity;
    lines.push(
      `${index + 1}. ${title} x ${item.quantity} = ${formatTHB(lineTotal)}`
    );
    if (item.custom_note && item.custom_note.trim()) {
      lines.push(`   รายละเอียดสั่งทำ: ${item.custom_note.trim()}`);
    }
  });

  lines.push("--------------------------------");
  lines.push(`ยอดรวมสินค้า: ${formatTHB(order.subtotal)}`);
  if (order.discount_amount > 0) {
    lines.push(`ส่วนลด: -${formatTHB(order.discount_amount)}`);
  }
  if (order.shipping_fee > 0) {
    lines.push(`ค่าจัดส่ง: ${formatTHB(order.shipping_fee)}`);
  } else {
    lines.push("ค่าจัดส่ง: ส่งฟรี");
  }
  lines.push(`ยอดสุทธิทั้งหมด: ${formatTHB(order.total_amount)}`);

  if (order.deposit_amount > 0) {
    lines.push(`ยอดมัดจำ: ${formatTHB(order.deposit_amount)}`);
  }
  if (order.paid_amount > 0) {
    lines.push(`ชำระแล้ว: ${formatTHB(order.paid_amount)}`);
  }
  const remaining = Math.max(0, order.total_amount - order.paid_amount);
  if (remaining > 0) {
    lines.push(`ยอดคงเหลือที่ต้องชำระ: ${formatTHB(remaining)}`);
  }

  lines.push(`สถานะชำระเงิน: ${paymentInfo.label}`);
  lines.push(`สถานะออเดอร์: ${fulfillmentInfo.label}`);

  if (order.tracking_number) {
    const courierPrefix = order.courier_name ? `${order.courier_name} ` : "";
    lines.push(`เลขพัสดุ: ${courierPrefix}${order.tracking_number}`);
  }
  if (order.note && order.note.trim()) {
    lines.push(`หมายเหตุ: ${order.note.trim()}`);
  }

  // แนบข้อมูลบัญชีธนาคารและพร้อมเพย์ของร้านค้าท้ายสรุปยอดอัตโนมัติ (เมื่อมีการตั้งค่าไว้)
  const paymentLines: string[] = [];
  if (shopInfo.bank_name?.trim()) {
    paymentLines.push(`ธนาคาร: ${shopInfo.bank_name.trim()}`);
  }
  if (shopInfo.bank_account_name?.trim()) {
    paymentLines.push(`ชื่อบัญชี: ${shopInfo.bank_account_name.trim()}`);
  }
  if (shopInfo.bank_account_number?.trim()) {
    paymentLines.push(`เลขบัญชี: ${shopInfo.bank_account_number.trim()}`);
  }
  if (shopInfo.promptpay_id?.trim()) {
    paymentLines.push(`พร้อมเพย์: ${shopInfo.promptpay_id.trim()}`);
  }

  if (paymentLines.length > 0) {
    lines.push("--------------------------------");
    lines.push("ช่องทางการชำระเงิน:");
    lines.push(...paymentLines);
  }

  lines.push("--------------------------------");
  lines.push("รบกวนตรวจสอบรายการและที่อยู่จัดส่ง หากถูกต้องสามารถแจ้งโอนได้เลยครับ");

  return lines.join("\n");
}
