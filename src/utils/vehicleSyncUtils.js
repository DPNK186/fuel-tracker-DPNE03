// Chuẩn hóa biển số xe (Xóa khoảng trắng, dấu chấm, dấu gạch ngang và đưa về chữ hoa)
export function normalizePlate(plate) {
  if (!plate) return '';
  return plate.toString().trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export const DELETED_VEHICLES_KEY = 'fuel_tracker_deleted_vehicles';

// Lấy danh sách các xe đã bị xóa tại thiết bị
export function getDeletedVehicles() {
  try {
    const raw = localStorage.getItem(DELETED_VEHICLES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

// Lưu vết một xe vừa bị xóa tại thiết bị
export function trackDeletedVehicle(vehicle) {
  if (!vehicle) return;
  try {
    const list = getDeletedVehicles();
    const normPlate = normalizePlate(vehicle.plateNumber);
    // Loại bỏ mục cũ nếu có để cập nhật mốc thời gian deletedAt mới nhất
    const filtered = list.filter(item => {
      const matchId = (vehicle.id && (item.id === vehicle.id || item.id?.toString() === vehicle.id?.toString()));
      const matchPlate = (normPlate && normalizePlate(item.plateNumber) === normPlate);
      return !matchId && !matchPlate;
    });

    filtered.push({
      id: vehicle.id,
      name: vehicle.name || 'Phương tiện không tên',
      plateNumber: vehicle.plateNumber || '',
      type: vehicle.type || 'Motorcycle',
      tankCapacity: vehicle.tankCapacity || null,
      deletedAt: new Date().toISOString()
    });

    localStorage.setItem(DELETED_VEHICLES_KEY, JSON.stringify(filtered));
  } catch (e) {
    console.error('Lỗi lưu vết xe đã xóa:', e);
  }
}

// Dọn dẹp một xe khỏi danh sách theo dõi xe đã xóa (sau khi đã xóa trên Cloud hoặc khôi phục về máy)
export function removeDeletedVehicle(identifier) {
  if (!identifier) return;
  try {
    let list = getDeletedVehicles();
    const normInput = typeof identifier === 'string' ? normalizePlate(identifier) : '';
    list = list.filter(item => {
      if (item.id === identifier || item.id?.toString() === identifier?.toString()) return false;
      if (normInput && normalizePlate(item.plateNumber) === normInput) return false;
      return true;
    });
    localStorage.setItem(DELETED_VEHICLES_KEY, JSON.stringify(list));
  } catch (e) {
    console.error('Lỗi dọn dẹp xe đã xóa:', e);
  }
}

// Xóa sạch danh sách theo dõi xe đã xóa
export function clearDeletedVehicles() {
  localStorage.removeItem(DELETED_VEHICLES_KEY);
}
