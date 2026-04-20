// client/src/pages/AppointmentBookingPage.js
// NÂNG CẤP: Thêm logic cảnh báo khi đặt lịch quá gấp (< 24h và < 6h)

import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import axios from 'axios';
import serviceService from '../services/serviceService';
import {
  FaCalendarAlt, FaCheckCircle, FaSpinner, FaInfoCircle, FaSun, FaMoon, FaCloudSun,
  FaExclamationTriangle, FaWallet, FaCreditCard, FaTimes, FaComments
} from 'react-icons/fa';
import './AppointmentBookingPage.css';
import { normalizeUserList } from '../utils/normalizeUser';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';

const formatTimeDiff = (milliseconds) => {
  if (milliseconds < 0) return "đã qua";
  const hours = Math.floor(milliseconds / (1000 * 60 * 60));
  const minutes = Math.floor((milliseconds % (1000 * 60 * 60)) / (1000 * 60));
  if (hours > 0) return `${hours} giờ ${minutes} phút`;
  return `${minutes} phút`;
};

const AppointmentBookingPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preSelectedServiceId = searchParams.get('service');

  const [user, setUser] = useState(null);
  const [isGuest, setIsGuest] = useState(true);

  const [formData, setFormData] = useState({
    serviceId: preSelectedServiceId ? parseInt(preSelectedServiceId) : '',
    doctorId: '',
    date: '',
    time: '',
    bookingFor: 'self',
    name: '',
    email: '',
    phone: '',
    gender: '',
    dob: '',
    reason: '',
    appointmentType: 'offline',
  });

  const [errors, setErrors] = useState({});
  const [services, setServices] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [availableSlots, setAvailableSlots] = useState({ morning: [], afternoon: [], evening: [] });

  const [loading, setLoading] = useState({
    services: false, doctors: false, slots: false, submit: false,
  });

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [warningModal, setWarningModal] = useState({
    isOpen: false, type: 'warning', title: '', message: '', details: ''
  });

  // === HELPERS ===
  const formatDateISO = (date) => {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getNextThreeDays = () => {
    const days = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 0; i < 3; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() + i);
      days.push(date);
    }
    return days;
  };

  // === LOAD DATA ===
  useEffect(() => {
    const token = localStorage.getItem('token');
    const userStr = localStorage.getItem('user');
    if (token && userStr) {
      try {
        const userData = JSON.parse(userStr);
        setUser(userData);
        setIsGuest(false);
        if (userData.role === 'patient') {
          setFormData(prev => ({
            ...prev,
            bookingFor: 'self',
            name: userData.full_name || '',
            email: userData.email || '',
            phone: userData.phone || '',
            gender: userData.gender || '',
            dob: userData.dob ? userData.dob.split('T')[0] : '',
          }));
        }
      } catch (error) { console.error('Parse user error:', error); }
    }

    const queryName = searchParams.get('name');
    const queryPhone = searchParams.get('phone');
    const queryEmail = searchParams.get('email');
    const querySpecialty = searchParams.get('specialty');
    const queryDate = searchParams.get('date');
    if (queryName || queryPhone || queryEmail || querySpecialty || queryDate) {
      setFormData(prev => ({
        ...prev,
        name: queryName || prev.name,
        phone: queryPhone || prev.phone,
        email: queryEmail || prev.email,
        date: queryDate || prev.date,
      }));
    }

    const loadAllServices = async () => {
      try {
        setLoading(prev => ({ ...prev, services: true }));
        const response = await serviceService.getPublicServices({ limit: 1000 });
        if (response.data.success) {
          setServices(response.data.data || []);
          if (preSelectedServiceId) handleServiceChange(preSelectedServiceId, response.data.data);
          const queriedSpecialty = searchParams.get('specialty');
          if (queriedSpecialty) {
            const matchingService = response.data.data.find(s => s.specialty_id === parseInt(queriedSpecialty));
            if (matchingService) handleServiceChange(matchingService.id, response.data.data);
          }
        }
      } catch (error) {
        console.error('Load services error:', error);
        toast.error('Không thể tải danh sách dịch vụ');
      } finally {
        setLoading(prev => ({ ...prev, services: false }));
      }
    };
    loadAllServices();
  }, [searchParams]);

  // Load doctors when service changes
  const handleServiceChange = async (serviceId, serviceList = services) => {
    setFormData(prev => ({ ...prev, serviceId, doctorId: '', date: '', time: '' }));
    setErrors(prev => ({ ...prev, serviceId: null, doctorId: null }));
    setDoctors([]);
    setAvailableSlots({ morning: [], afternoon: [], evening: [] });
    if (!serviceId) return;

    try {
      setLoading(prev => ({ ...prev, doctors: true }));
      const selectedService = serviceList.find(s => s.id === parseInt(serviceId));
      let doctorsData = [];
      if (selectedService && selectedService.allow_doctor_choice) {
        const response = await axios.get(`${API_URL}/services/${serviceId}/doctors`);
        if (response.data.success) doctorsData = response.data.doctors || [];
      } else if (selectedService && !selectedService.allow_doctor_choice) {
        toast.info('Dịch vụ này sẽ tự động phân công bác sĩ.');
      }
      setDoctors(normalizeUserList(doctorsData, 'doctor'));
    } catch (error) {
      console.error('Load doctors error:', error);
      toast.error('Lỗi tải danh sách bác sĩ cho dịch vụ này.');
    } finally {
      setLoading(prev => ({ ...prev, doctors: false }));
    }
  };

  // Load slots when doctor or date changes
  useEffect(() => {
    const loadSlots = async () => {
      if (!formData.doctorId || !formData.date || !formData.serviceId) {
        setAvailableSlots({ morning: [], afternoon: [], evening: [] });
        return;
      }
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const selectedDate = new Date(formData.date); selectedDate.setHours(0, 0, 0, 0);
      if (selectedDate < today) {
        setAvailableSlots({ morning: [], afternoon: [], evening: [] });
        toast.error('Không thể chọn ngày trong quá khứ.');
        return;
      }
      try {
        setLoading(prev => ({ ...prev, slots: true }));
        const response = await axios.get(`${API_URL}/appointments/available-slots`, {
          params: { doctor_id: formData.doctorId, date: formData.date, service_id: formData.serviceId }
        });
        if (response.data.success) {
          const grouped = response.data.data.grouped || { morning: [], afternoon: [], evening: [] };
          const now = new Date();
          const isToday = (formData.date === formatDateISO(now));
          if (isToday) {
            const currentMinutes = now.getHours() * 60 + now.getMinutes();
            const filterSlots = (slots) => slots.map(slot => {
              const [h, m] = slot.time.split(':').map(Number);
              if ((h * 60 + m) <= currentMinutes && slot.status === 'available')
                return { ...slot, status: 'unavailable', reason: 'Đã qua giờ' };
              return slot;
            });
            grouped.morning = filterSlots(grouped.morning);
            grouped.afternoon = filterSlots(grouped.afternoon);
            grouped.evening = filterSlots(grouped.evening);
          }
          setAvailableSlots(grouped);
          const allSlots = Object.values(grouped).flat();
          if (allSlots.length === 0) toast.info('Bác sĩ không có lịch làm việc vào ngày này.');
          else if (allSlots.every(s => s.status !== 'available')) toast.info('Bác sĩ đã kín lịch vào ngày này.');
        } else {
          setAvailableSlots({ morning: [], afternoon: [], evening: [] });
          toast.info(response.data.message || 'Không có khung giờ trống');
        }
      } catch (error) {
        console.error('Load slots error:', error);
        setAvailableSlots({ morning: [], afternoon: [], evening: [] });
        toast.error(error.response?.data?.message || 'Lỗi tải khung giờ');
      } finally {
        setLoading(prev => ({ ...prev, slots: false }));
      }
    };
    loadSlots();
  }, [formData.doctorId, formData.date, formData.serviceId]);

  // === HANDLERS ===
  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: null }));
    if (name === 'serviceId') handleServiceChange(value);
    if (name === 'doctorId' || name === 'date') {
      setFormData(prev => ({ ...prev, time: '' }));
      setErrors(prev => ({ ...prev, time: null }));
    }
    if (name === 'bookingFor') {
      if (value === 'self' && user) {
        setFormData(prev => ({
          ...prev, name: user.full_name || '', email: user.email || '',
          phone: user.phone || '', gender: user.gender || '',
          dob: user.dob ? user.dob.split('T')[0] : '',
        }));
      } else {
        setFormData(prev => ({ ...prev, name: '', email: '', phone: '', gender: '', dob: '' }));
      }
      setErrors(prev => ({ ...prev, name: null, email: null, phone: null, dob: null }));
    }
  };

  const handleTimeSelect = (timeSlot) => {
    const now = new Date();
    const isToday = (formData.date === formatDateISO(now));
    if (isToday) {
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      const [h, m] = timeSlot.time.split(':').map(Number);
      if ((h * 60 + m) <= currentMinutes) {
        toast.warn('Không thể chọn giờ trong quá khứ.');
        return;
      }
    }
    if (timeSlot.status === 'available') {
      setFormData(prev => ({ ...prev, time: timeSlot.time }));
      setErrors(prev => ({ ...prev, time: null }));
    } else {
      toast.warn(`Slot này không khả dụng: ${timeSlot.reason}`);
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.serviceId) newErrors.serviceId = 'Vui lòng chọn dịch vụ.';
    if (!formData.doctorId) newErrors.doctorId = 'Vui lòng chọn bác sĩ.';
    if (!formData.date) newErrors.date = 'Vui lòng chọn ngày khám.';
    if (!formData.time) newErrors.time = 'Vui lòng chọn giờ khám.';
    if (!formData.name.trim()) newErrors.name = 'Vui lòng nhập họ tên.';
    if (!formData.email.trim()) newErrors.email = 'Vui lòng nhập email.';
    if (!formData.phone.trim()) newErrors.phone = 'Vui lòng nhập số điện thoại.';
    if (!formData.dob) newErrors.dob = 'Vui lòng chọn ngày sinh.';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleConfirmBooking = () => {
    if (!validateForm()) {
      toast.error('Vui lòng điền đầy đủ các trường bắt buộc.');
      return;
    }
    const now = new Date();
    const appointmentTime = new Date(`${formData.date}T${formData.time}:00`);
    const diffInMillis = appointmentTime.getTime() - now.getTime();
    const diffInHours = diffInMillis / (1000 * 60 * 60);
    const nowStr = now.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const apptDateStr = new Date(formData.date).toLocaleDateString('vi-VN');
    const apptStr = `${formData.time} ngày ${apptDateStr}`;
    const timeRemaining = formatTimeDiff(diffInMillis);

    if (diffInHours < 6) {
      setWarningModal({
        isOpen: true, type: 'danger', title: 'Cảnh báo quan trọng!',
        message: `Bạn đặt lịch vào lúc ${apptStr}. Hiện tại là ${nowStr} (chỉ còn ${timeRemaining}).`,
        details: 'Bạn sẽ KHÔNG THỂ HỦY LỊCH hoặc ĐỔI LỊCH. Nếu không đến, khoản thanh toán online (nếu có) sẽ không được hoàn lại. Bạn có chắc chắn muốn tiếp tục?'
      });
      return;
    }
    if (diffInHours < 24) {
      setWarningModal({
        isOpen: true, type: 'warning', title: 'Lưu ý đổi lịch!',
        message: `Bạn đặt lịch vào lúc ${apptStr}. Hiện tại là ${nowStr} (còn ${timeRemaining}).`,
        details: 'Theo quy định, bạn sẽ KHÔNG THỂ ĐỔI LỊCH (cần đổi trước 24 giờ). Bạn có chắc chắn muốn tiếp tục?'
      });
      return;
    }
    setShowConfirmModal(true);
  };

  const handleProceedFromWarning = () => {
    setWarningModal({ isOpen: false, type: '', message: '', details: '' });
    setShowConfirmModal(true);
  };

  const handleCloseWarning = () => {
    setWarningModal({ isOpen: false, type: '', message: '', details: '' });
  };

  const handleSubmitBooking = async (paymentMethod) => {
    if (!validateForm()) {
      toast.error('Thông tin không hợp lệ, vui lòng kiểm tra lại.');
      setShowConfirmModal(false);
      return;
    }
    try {
      setLoading(prev => ({ ...prev, submit: true }));
      setShowConfirmModal(false);
      setShowPaymentModal(false);
      const token = localStorage.getItem('token');
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const payload = {
        service_id: formData.serviceId, doctor_id: formData.doctorId,
        appointment_date: formData.date, appointment_start_time: formData.time,
        appointment_type: formData.appointmentType, reason: formData.reason,
        payment_method: paymentMethod, guest_name: formData.name,
        guest_email: formData.email, guest_phone: formData.phone,
        guest_gender: formData.gender, guest_dob: formData.dob,
      };
      const response = await axios.post(`${API_URL}/appointments`, payload, { headers });
      if (response.data.success) {
        toast.success('Đặt lịch thành công!');
        const appointmentData = response.data.data;
        if (response.data.paymentRequired && response.data.paymentUrl) {
          window.location.href = response.data.paymentUrl;
        } else {
          navigate(`/lich-hen/${appointmentData.appointment.code}`);
        }
      }
    } catch (error) {
      console.error('Booking error:', error);
      const errorMsg = error.response?.data?.message || 'Đặt lịch thất bại';
      toast.error(errorMsg);
      if (error.response?.status === 400) setErrors(prev => ({ ...prev, submit: errorMsg }));
    } finally {
      setLoading(prev => ({ ...prev, submit: false }));
    }
  };

  // === RENDER DATA ===
  const nextThreeDays = getNextThreeDays();
  const selectedService = services.find(s => s.id === parseInt(formData.serviceId));
  const selectedDoctor = doctors.find(d => d.id === parseInt(formData.doctorId));

  const renderError = (fieldName) => {
    if (errors[fieldName]) {
      return (
        <small className="appointment-booking-page-error-text">
          {errors[fieldName]}
        </small>
      );
    }
    return null;
  };

  return (
    <div className="appointment-booking-page-root">
      <div className="appointment-booking-page-container">

        {/* ===== HEADER ===== */}
        <div className="appointment-booking-page-header">
          <div className="appointment-booking-page-header-top">
            <button
              className="appointment-booking-page-back-btn"
              onClick={() => navigate(-1)}
              title="Quay lại"
            >
              ← Quay lại
            </button>
            <button
              className="appointment-booking-page-switch-btn"
              onClick={() => navigate('/dat-lich-tu-van')}
              title="Đặt lịch tư vấn"
            >
              <FaComments /> Tư vấn trực tuyến
            </button>
          </div>
          <FaCalendarAlt />
          <h1>Đặt lịch khám bệnh</h1>
          <p>Vui lòng hoàn tất các thông tin dưới đây để đặt lịch</p>
        </div>

        {/* ===== MAIN CONTENT ===== */}
        <div className="appointment-booking-page-content">
          <div className="appointment-booking-page-form-wrapper">

            {/* LEFT COL: Appointment Details */}
            <div className="appointment-booking-page-left-col">
              <h2>Nội dung chi tiết đặt hẹn</h2>

              {/* 1. Service */}
              <div className="appointment-booking-page-form-group">
                <label>Dịch vụ khám *</label>
                <select
                  name="serviceId"
                  className={`appointment-booking-page-form-control ${errors.serviceId ? 'appointment-booking-page-input-error' : ''}`}
                  value={formData.serviceId}
                  onChange={handleFormChange}
                >
                  <option value="">-- Chọn dịch vụ --</option>
                  {services.map(service => (
                    <option key={service.id} value={service.id}>
                      {service.name} ({service.price?.toLocaleString('vi-VN')} VNĐ)
                    </option>
                  ))}
                </select>
                {renderError('serviceId')}
              </div>

              {/* 2. Doctor */}
              <div className="appointment-booking-page-form-group">
                <label>Bác sĩ *</label>
                <select
                  name="doctorId"
                  className={`appointment-booking-page-form-control ${errors.doctorId ? 'appointment-booking-page-input-error' : ''}`}
                  value={formData.doctorId}
                  onChange={handleFormChange}
                  disabled={!formData.serviceId || loading.doctors}
                >
                  <option value="">-- Chọn bác sĩ --</option>
                  {loading.doctors && <option>Đang tải bác sĩ...</option>}
                  {doctors.map(doctor => (
                    <option key={doctor.id} value={doctor.id}>
                      BS. {doctor.full_name}{doctor.specialty?.name ? ` (${doctor.specialty.name})` : ''}
                    </option>
                  ))}
                </select>
                {renderError('doctorId')}
                {!selectedService?.allow_doctor_choice && formData.serviceId && (
                  <small className="appointment-booking-page-info-text">
                    <FaInfoCircle /> Dịch vụ này sẽ được tự động phân công bác sĩ.
                  </small>
                )}
              </div>

              {/* 3. Date */}
              <div className="appointment-booking-page-form-group">
                <label>Thời gian khám *</label>
                <div className="appointment-booking-page-date-tabs">
                  {nextThreeDays.map(date => (
                    <button
                      key={date.toISOString()}
                      className={`appointment-booking-page-date-tab ${formData.date === formatDateISO(date) ? 'appointment-booking-page-date-tab-active' : ''}`}
                      onClick={() => {
                        setFormData(prev => ({ ...prev, date: formatDateISO(date), time: '' }));
                        setErrors(prev => ({ ...prev, date: null }));
                      }}
                    >
                      <span>{date.toLocaleDateString('vi-VN', { weekday: 'long' })}</span>
                      <strong>{date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}</strong>
                    </button>
                  ))}
                  <input
                    type="date"
                    className={`appointment-booking-page-date-picker-btn ${errors.date ? 'appointment-booking-page-input-error' : ''}`}
                    value={formData.date}
                    min={formatDateISO(new Date())}
                    onChange={(e) => {
                      setFormData(prev => ({ ...prev, date: e.target.value, time: '' }));
                      setErrors(prev => ({ ...prev, date: null }));
                    }}
                  />
                </div>
                {renderError('date')}
              </div>

              {/* 4. Time Slots */}
              {formData.date && (
                <div className="appointment-booking-page-time-picker">
                  {loading.slots ? (
                    <div className="appointment-booking-page-loading-spinner">
                      <FaSpinner className="appointment-booking-page-fa-spin" />
                      <p>Đang tải khung giờ...</p>
                    </div>
                  ) : (
                    <>
                      {availableSlots.morning.length > 0 && (
                        <div className="appointment-booking-page-time-period">
                          <h4><FaSun /> Buổi sáng</h4>
                          <div className="appointment-booking-page-time-slots-grid">
                            {availableSlots.morning.map((slot) => (
                              <button
                                key={slot.time}
                                className={`appointment-booking-page-time-slot ${formData.time === slot.time ? 'appointment-booking-page-time-slot-active' : ''}`}
                                onClick={() => handleTimeSelect(slot)}
                                disabled={slot.status !== 'available'}
                                title={slot.reason}
                              >
                                {slot.time}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {availableSlots.afternoon.length > 0 && (
                        <div className="appointment-booking-page-time-period">
                          <h4><FaCloudSun /> Buổi chiều</h4>
                          <div className="appointment-booking-page-time-slots-grid">
                            {availableSlots.afternoon.map((slot) => (
                              <button
                                key={slot.time}
                                className={`appointment-booking-page-time-slot ${formData.time === slot.time ? 'appointment-booking-page-time-slot-active' : ''}`}
                                onClick={() => handleTimeSelect(slot)}
                                disabled={slot.status !== 'available'}
                                title={slot.reason}
                              >
                                {slot.time}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {availableSlots.evening.length > 0 && (
                        <div className="appointment-booking-page-time-period">
                          <h4><FaMoon /> Buổi tối</h4>
                          <div className="appointment-booking-page-time-slots-grid">
                            {availableSlots.evening.map((slot) => (
                              <button
                                key={slot.time}
                                className={`appointment-booking-page-time-slot ${formData.time === slot.time ? 'appointment-booking-page-time-slot-active' : ''}`}
                                onClick={() => handleTimeSelect(slot)}
                                disabled={slot.status !== 'available'}
                                title={slot.reason}
                              >
                                {slot.time}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {!availableSlots.morning.length && !availableSlots.afternoon.length && !availableSlots.evening.length && (
                        <div className="appointment-booking-page-no-data-box">
                          <FaExclamationTriangle />
                          <h3>Không có lịch trống</h3>
                          <p>Bác sĩ đã kín lịch hoặc không làm việc vào ngày này. Vui lòng chọn ngày khác.</p>
                        </div>
                      )}
                      {renderError('time')}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* RIGHT COL: Patient Info */}
            <div className="appointment-booking-page-right-col">
              <h2>Thông tin khách hàng</h2>

              {!isGuest && (
                <div className="appointment-booking-page-form-group">
                  <label>Đặt lịch cho</label>
                  <div className="appointment-booking-page-radio-group">
                    <label>
                      <input
                        type="radio" name="bookingFor" value="self"
                        checked={formData.bookingFor === 'self'}
                        onChange={handleFormChange}
                      />
                      Bản thân
                    </label>
                    <label>
                      <input
                        type="radio" name="bookingFor" value="other"
                        checked={formData.bookingFor === 'other'}
                        onChange={handleFormChange}
                      />
                      Người thân
                    </label>
                  </div>
                </div>
              )}

              <div className="appointment-booking-page-form-grid">
                <div className="appointment-booking-page-form-group">
                  <label>Họ và tên *</label>
                  <input
                    type="text" name="name" placeholder="Nhập họ và tên"
                    value={formData.name} onChange={handleFormChange}
                    className={errors.name ? 'appointment-booking-page-input-error' : ''}
                  />
                  {renderError('name')}
                </div>
                <div className="appointment-booking-page-form-group">
                  <label>Giới tính</label>
                  <select name="gender" value={formData.gender} onChange={handleFormChange}>
                    <option value="">-- Chọn --</option>
                    <option value="male">Nam</option>
                    <option value="female">Nữ</option>
                    <option value="other">Khác</option>
                  </select>
                </div>
                <div className="appointment-booking-page-form-group">
                  <label>Ngày tháng năm sinh *</label>
                  <input
                    type="date" name="dob" value={formData.dob} onChange={handleFormChange}
                    className={errors.dob ? 'appointment-booking-page-input-error' : ''}
                  />
                  {renderError('dob')}
                </div>
                <div className="appointment-booking-page-form-group">
                  <label>Số điện thoại *</label>
                  <input
                    type="tel" name="phone" placeholder="Nhập số điện thoại"
                    value={formData.phone} onChange={handleFormChange}
                    className={errors.phone ? 'appointment-booking-page-input-error' : ''}
                  />
                  {renderError('phone')}
                </div>
                <div className="appointment-booking-page-form-group full-width">
                  <label>Email *</label>
                  <input
                    type="email" name="email" placeholder="Nhập email"
                    value={formData.email} onChange={handleFormChange}
                    className={errors.email ? 'appointment-booking-page-input-error' : ''}
                  />
                  {renderError('email')}
                </div>
                <div className="appointment-booking-page-form-group full-width">
                  <label>Lý do khám (Không bắt buộc)</label>
                  <textarea
                    name="reason" placeholder="Nhập lý do khám..."
                    value={formData.reason} onChange={handleFormChange}
                  />
                </div>
              </div>

              <div className="appointment-booking-page-terms">
                <input type="checkbox" id="terms" defaultChecked />
                <label htmlFor="terms">
                  Tôi đã đọc và đồng ý với{' '}
                  <a href="/terms" target="_blank" rel="noopener noreferrer">
                    Chính sách bảo vệ dữ liệu cá nhân
                  </a>.
                </label>
              </div>

              <button
                className="appointment-booking-page-btn-confirm"
                onClick={handleConfirmBooking}
                disabled={loading.submit}
              >
                {loading.submit
                  ? <FaSpinner className="appointment-booking-page-fa-spin" />
                  : <FaCheckCircle />
                }
                Gửi thông tin
              </button>
            </div>

          </div>
        </div>

        {/* ===== CONFIRM MODAL ===== */}
        {showConfirmModal && (
          <div className="appointment-booking-page-modal-overlay" onClick={() => setShowConfirmModal(false)}>
            <div className="appointment-booking-page-modal-content" onClick={e => e.stopPropagation()}>
              <h2>Xác nhận thông tin đặt lịch</h2>
              <div className="appointment-booking-page-confirm-details">
                <p><strong>Dịch vụ:</strong> {selectedService?.name}</p>
                <p><strong>Bác sĩ:</strong> {selectedDoctor ? `BS. ${selectedDoctor.full_name}` : 'Sẽ được phân công'}</p>
                <p><strong>Ngày khám:</strong> {formData.date}</p>
                <p><strong>Giờ khám:</strong> {formData.time}</p>
                <p><strong>Khách hàng:</strong> {formData.name}</p>
                <p><strong>Giá:</strong> {selectedService?.price?.toLocaleString('vi-VN')} VNĐ</p>
              </div>
              <div className="appointment-booking-page-modal-actions">
                <button className="appointment-booking-page-btn-cancel" onClick={() => setShowConfirmModal(false)}>
                  Hủy
                </button>
                <button className="appointment-booking-page-btn-payment" onClick={() => setShowPaymentModal(true)}>
                  Chọn hình thức thanh toán
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ===== PAYMENT MODAL ===== */}
        {showPaymentModal && (
          <div className="appointment-booking-page-modal-overlay" onClick={() => setShowPaymentModal(false)}>
            <div
              className="appointment-booking-page-modal-content appointment-booking-page-payment-modal"
              onClick={e => e.stopPropagation()}
            >
              <h2>Chọn hình thức thanh toán</h2>
              <div className="appointment-booking-page-payment-options">
                <button
                  className="appointment-booking-page-payment-option"
                  onClick={() => handleSubmitBooking('cash')}
                  disabled={loading.submit}
                >
                  <FaWallet />
                  <span>Thanh toán tiền mặt</span>
                  <small>Thanh toán khi đến khám</small>
                </button>
                <button
                  className="appointment-booking-page-payment-option"
                  onClick={() => handleSubmitBooking('online')}
                  disabled={loading.submit}
                >
                  <FaCreditCard />
                  <span>Thanh toán online</span>
                  <small>VNPay, MoMo, ATM...</small>
                </button>
              </div>
              {loading.submit && (
                <div className="appointment-booking-page-loading-spinner">
                  <FaSpinner className="appointment-booking-page-fa-spin" />
                  <p>Đang xử lý...</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ===== WARNING MODAL ===== */}
        {warningModal.isOpen && (
          <div className="appointment-booking-page-modal-overlay" onClick={handleCloseWarning}>
            <div
              className={`appointment-booking-page-modal-content appointment-booking-page-warning-modal ${warningModal.type === 'danger' ? 'type-danger' : 'type-warning'}`}
              onClick={e => e.stopPropagation()}
            >
              <div className="appointment-booking-page-modal-header">
                <h2><FaExclamationTriangle /> {warningModal.title}</h2>
                <button className="appointment-booking-page-modal-close-btn" onClick={handleCloseWarning}>
                  <FaTimes />
                </button>
              </div>
              <div className="appointment-booking-page-modal-body">
                <p className="appointment-booking-page-warning-message">{warningModal.message}</p>
                <p className="appointment-booking-page-warning-details">{warningModal.details}</p>
              </div>
              <div className="appointment-booking-page-modal-actions">
                <button className="appointment-booking-page-btn-cancel" onClick={handleCloseWarning}>
                  Chọn lại
                </button>
                <button
                  className={`appointment-booking-page-btn-payment ${warningModal.type === 'danger' ? 'btn-danger' : 'btn-warning'}`}
                  onClick={handleProceedFromWarning}
                >
                  Tôi hiểu, Tiếp tục
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default AppointmentBookingPage;