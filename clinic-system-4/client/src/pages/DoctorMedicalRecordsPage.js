// client/src/pages/DoctorMedicalRecordsPage.js
// Trang quản lý hồ sơ bệnh nhân dành cho Bác sĩ
// Data source: getDoctorAppointments → appointments + MedicalRecord (included)

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import appointmentService from '../services/appointmentService';
import consultationService from '../services/consultationService';
import { useContext } from 'react';
import { AuthContext } from '../contexts/AuthContext';
import './DoctorMedicalRecordsPage.css';

import {
  FaFileMedicalAlt, FaSearch, FaUserInjured, FaCalendarAlt,
  FaEdit, FaEye, FaSpinner, FaCommentMedical, FaVideo,
  FaComments, FaFilter, FaStethoscope, FaNotesMedical,
  FaCheckCircle, FaExclamationTriangle, FaClock, FaHashtag,
  FaHospital, FaTimes, FaPlus, FaTimesCircle, FaSyncAlt,
  FaChevronDown, FaClipboardList, FaPills
} from 'react-icons/fa';

const SHOWN_STATUSES = ['confirmed', 'upcoming', 'in_progress', 'completed', 'passed'];

const STATUS_MAP = {
  confirmed:   { label: 'Đã xác nhận', cls: 'dmrp-s-confirmed'  },
  upcoming:    { label: 'Sắp tới',     cls: 'dmrp-s-upcoming'   },
  in_progress: { label: 'Đang khám',   cls: 'dmrp-s-inprogress' },
  completed:   { label: 'Hoàn thành',  cls: 'dmrp-s-completed'  },
  passed:      { label: 'Đã qua',      cls: 'dmrp-s-passed'     },
};

const DoctorMedicalRecordsPage = () => {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const isStaff = user?.role === 'staff';

  const [activeTab, setActiveTab]             = useState('appointments');
  const [appointments, setAppointments]       = useState([]);
  const [consultations, setConsultations]     = useState([]);
  const [apptLoading, setApptLoading]         = useState(true);
  const [consultLoading, setConsultLoading]   = useState(false);
  const [search, setSearch]                   = useState('');
  const [statusFilter, setStatusFilter]       = useState('');
  const [recordFilter, setRecordFilter]       = useState('');
  const [consultStatusFilter, setConsultStatusFilter] = useState('completed');
  const [showFilterMenu, setShowFilterMenu]   = useState(false);

  const loadAppointments = useCallback(async () => {
    setApptLoading(true);
    try {
      let res;
      if (isStaff) {
        // Staff dùng API clinical-queue (chỉ lịch khám dịch vụ, sắp xếp theo queue_number)
        const today = new Date().toISOString().split('T')[0];
        res = await appointmentService.getClinicalQueue({ date: today, limit: 200 });
      } else {
        res = await appointmentService.getDoctorAppointments({ limit: 200 });
      }
      if (res.data.success) {
        const relevant = (res.data.data || []).filter(a => SHOWN_STATUSES.includes(a.status));
        setAppointments(relevant);
      }
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải danh sách lịch hẹn');
    } finally {
      setApptLoading(false);
    }
  }, [isStaff]);

  const loadConsultations = useCallback(async () => {
    setConsultLoading(true);
    try {
      const res = await consultationService.getDoctorConsultations({ limit: 100 });
      if (res.data.success) {
        setConsultations(res.data.consultations || res.data.data || []);
      }
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải danh sách tư vấn');
    } finally {
      setConsultLoading(false);
    }
  }, []);

  useEffect(() => { loadAppointments(); }, [loadAppointments]);

  useEffect(() => {
    if (activeTab === 'consultations' && consultations.length === 0) {
      loadConsultations();
    }
  }, [activeTab, consultations.length, loadConsultations]);

  const filteredAppointments = useMemo(() => {
    return appointments.filter(a => {
      const name = a.Patient?.User?.full_name || a.Patient?.user?.full_name || a.guest_name || '';
      const code = a.code || '';
      const diag = a.MedicalRecord?.diagnosis || '';
      const matchSearch = !search ||
        name.toLowerCase().includes(search.toLowerCase()) ||
        code.toLowerCase().includes(search.toLowerCase()) ||
        diag.toLowerCase().includes(search.toLowerCase());
      const matchStatus = !statusFilter || a.status === statusFilter;
      const hasRecord   = !!a.MedicalRecord;
      const matchRecord = !recordFilter ||
        (recordFilter === 'has'  && hasRecord)  ||
        (recordFilter === 'none' && !hasRecord);
      return matchSearch && matchStatus && matchRecord;
    });
  }, [appointments, search, statusFilter, recordFilter]);

  const filteredConsultations = useMemo(() => {
    return consultations.filter(c => {
      const name = c.Patient?.user?.full_name || c.Patient?.User?.full_name || '';
      const matchSearch = !search || name.toLowerCase().includes(search.toLowerCase());
      const matchStatus = !consultStatusFilter || c.status === consultStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [consultations, search, consultStatusFilter]);

  const stats = useMemo(() => ({
    total:     appointments.length,
    hasRecord: appointments.filter(a => !!a.MedicalRecord).length,
    noRecord:  appointments.filter(a => !a.MedicalRecord && ['completed','passed'].includes(a.status)).length,
  }), [appointments]);

  const getPatientName = (a) =>
    a.Patient?.User?.full_name || a.Patient?.user?.full_name || a.guest_name || 'Khách vãng lai';

  const formatDate = (d) => {
    if (!d) return 'N/A';
    return new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const formatDateTime = (d) => {
    if (!d) return 'N/A';
    return new Date(d).toLocaleString('vi-VN', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  };

  const getConsultTypeIcon = (type) => {
    if (type === 'video') return <FaVideo    className="dmrp-type-icon dmrp-type-video"   />;
    if (type === 'chat')  return <FaComments className="dmrp-type-icon dmrp-type-chat"    />;
    return                       <FaHospital className="dmrp-type-icon dmrp-type-offline" />;
  };

  const clearFilters = () => {
    setSearch(''); setStatusFilter(''); setRecordFilter(''); setConsultStatusFilter('');
  };

  const hasActiveFilter = search || statusFilter || recordFilter || consultStatusFilter;

  return (
    <div className="dmrp-page">
      <div className="dmrp-wrapper">

        {/* HEADER */}
        <div className="dmrp-header">
          <div className="dmrp-header-left">
            <div className="dmrp-header-icon"><FaFileMedicalAlt /></div>
            <div>
              <h1 className="dmrp-title">Hồ Sơ Bệnh Nhân</h1>
              <p className="dmrp-subtitle">Quản lý kết quả khám & tư vấn của bệnh nhân bạn phụ trách</p>
            </div>
          </div>
          <div className="dmrp-header-stats">
            <div className="dmrp-stat-chip">
              <FaClipboardList /><span>{stats.total} lịch hẹn</span>
            </div>
            <div className="dmrp-stat-chip dmrp-chip-green">
              <FaCheckCircle /><span>{stats.hasRecord} có hồ sơ</span>
            </div>
            {stats.noRecord > 0 && (
              <div className="dmrp-stat-chip dmrp-chip-orange">
                <FaExclamationTriangle /><span>{stats.noRecord} chưa nhập</span>
              </div>
            )}
          </div>
        </div>

        {/* TABS */}
        <div className="dmrp-tabs">
          <button className={`dmrp-tab ${activeTab === 'appointments' ? 'dmrp-tab-active' : ''}`} onClick={() => setActiveTab('appointments')}>
            <FaStethoscope /> Khám dịch vụ <span className="dmrp-tab-count">{stats.total}</span>
          </button>
          <button className={`dmrp-tab ${activeTab === 'consultations' ? 'dmrp-tab-active' : ''}`} onClick={() => setActiveTab('consultations')}>
            <FaCommentMedical /> Tư vấn <span className="dmrp-tab-count">{consultations.length}</span>
          </button>
        </div>

        {/* TOOLBAR */}
        <div className="dmrp-toolbar">
          <div className="dmrp-search-box">
            <FaSearch className="dmrp-search-icon" />
            <input type="text" placeholder="Tìm tên bệnh nhân, mã lịch hẹn, chẩn đoán..." value={search} onChange={e => setSearch(e.target.value)} className="dmrp-search-input" />
            {search && <button className="dmrp-search-clear" onClick={() => setSearch('')}><FaTimes /></button>}
          </div>

          <div className="dmrp-filter-wrap">
            <button
              className={`dmrp-filter-btn ${showFilterMenu ? 'dmrp-filter-btn-active' : ''} ${hasActiveFilter ? 'dmrp-filter-btn-has' : ''}`}
              onClick={() => setShowFilterMenu(!showFilterMenu)}
            >
              <FaFilter /> Bộ lọc
              {hasActiveFilter && <span className="dmrp-filter-dot" />}
              <FaChevronDown className={showFilterMenu ? 'dmrp-chevron-up' : ''} />
            </button>

            {showFilterMenu && (
              <div className="dmrp-filter-panel">
                {activeTab === 'appointments' && (
                  <>
                    <div className="dmrp-filter-group">
                      <div className="dmrp-filter-group-label">Trạng thái lịch hẹn</div>
                      <div className="dmrp-filter-chips">
                        {[{val:'',label:'Tất cả'},{val:'confirmed',label:'Đã xác nhận'},{val:'upcoming',label:'Sắp tới'},{val:'in_progress',label:'Đang khám'},{val:'completed',label:'Hoàn thành'},{val:'passed',label:'Đã qua'}].map(o => (
                          <button key={o.val} className={`dmrp-chip-btn ${statusFilter === o.val ? 'dmrp-chip-active' : ''}`} onClick={() => setStatusFilter(o.val)}>{o.label}</button>
                        ))}
                      </div>
                    </div>
                    <div className="dmrp-filter-group">
                      <div className="dmrp-filter-group-label">Tình trạng hồ sơ y tế</div>
                      <div className="dmrp-filter-chips">
                        {[{val:'',label:'Tất cả'},{val:'has',label:'✅ Đã có hồ sơ'},{val:'none',label:'⚠️ Chưa nhập hồ sơ'}].map(o => (
                          <button key={o.val} className={`dmrp-chip-btn ${recordFilter === o.val ? 'dmrp-chip-active' : ''}`} onClick={() => setRecordFilter(o.val)}>{o.label}</button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
                {activeTab === 'consultations' && (
                  <div className="dmrp-filter-group">
                    <div className="dmrp-filter-group-label">Trạng thái tư vấn</div>
                    <div className="dmrp-filter-chips">
                      {[{val:'',label:'Tất cả'},{val:'pending',label:'Chờ xác nhận'},{val:'confirmed',label:'Đã xác nhận'},{val:'in_progress',label:'Đang diễn ra'},{val:'completed',label:'Hoàn thành'},{val:'cancelled',label:'Đã hủy'}].map(o => (
                        <button key={o.val} className={`dmrp-chip-btn ${consultStatusFilter === o.val ? 'dmrp-chip-active' : ''}`} onClick={() => setConsultStatusFilter(o.val)}>{o.label}</button>
                      ))}
                    </div>
                  </div>
                )}
                {hasActiveFilter && (
                  <button className="dmrp-clear-filter-btn" onClick={clearFilters}><FaTimesCircle /> Xóa tất cả bộ lọc</button>
                )}
              </div>
            )}
          </div>

          <button className="dmrp-refresh-btn" onClick={activeTab === 'appointments' ? loadAppointments : loadConsultations} title="Làm mới">
            <FaSyncAlt />
          </button>
        </div>

        {hasActiveFilter && (
          <div className="dmrp-result-bar">
            Tìm thấy <strong>{activeTab === 'appointments' ? filteredAppointments.length : filteredConsultations.length}</strong> kết quả
            <button className="dmrp-clear-link" onClick={clearFilters}>Xóa bộ lọc</button>
          </div>
        )}

        {/* TAB: KHÁM DỊCH VỤ */}
        {activeTab === 'appointments' && (
          <div className="dmrp-list">
            {apptLoading ? (
              <div className="dmrp-loading"><FaSpinner className="dmrp-spin" /><span>Đang tải...</span></div>
            ) : filteredAppointments.length === 0 ? (
              <div className="dmrp-empty"><FaExclamationTriangle /><h3>Không tìm thấy lịch hẹn nào</h3><p>Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.</p></div>
            ) : filteredAppointments.map(appt => {
              const hasRecord = !!appt.MedicalRecord;
              const canEnter  = ['completed', 'passed', 'in_progress'].includes(appt.status);
              const ss        = STATUS_MAP[appt.status] || { label: appt.status, cls: 'dmrp-s-default' };

              return (
                <div key={appt.id} className={`dmrp-card ${hasRecord ? 'dmrp-card-has-record' : canEnter ? 'dmrp-card-needs-record' : 'dmrp-card-default'}`}>
                  <div className="dmrp-card-header">
                    <div className="dmrp-card-code"><FaHashtag />{appt.code}</div>
                    <div className="dmrp-card-meta">
                      <FaCalendarAlt /> {formatDate(appt.appointment_date)}
                      {appt.appointment_start_time && <span className="dmrp-time">{appt.appointment_start_time.slice(0,5)}</span>}
                    </div>
                    <span className={`dmrp-badge ${ss.cls}`}>{ss.label}</span>
                    <span className={`dmrp-badge ${hasRecord ? 'dmrp-rs-has' : 'dmrp-rs-none'}`}>
                      {hasRecord ? '✅ Đã có hồ sơ' : '⚠️ Chưa nhập hồ sơ'}
                    </span>
                  </div>

                  <div className="dmrp-card-body">
                    <div className="dmrp-info-col">
                      <div className="dmrp-info-label"><FaUserInjured /> Bệnh nhân</div>
                      <div className="dmrp-patient-name">{getPatientName(appt)}</div>
                      {(appt.Patient?.User?.phone || appt.Patient?.user?.phone) && (
                        <div className="dmrp-patient-phone">{appt.Patient?.User?.phone || appt.Patient?.user?.phone}</div>
                      )}
                    </div>

                    <div className="dmrp-info-col">
                      <div className="dmrp-info-label"><FaStethoscope /> Dịch vụ</div>
                      <div className="dmrp-info-value">{appt.Service?.name || <span className="dmrp-empty-text">N/A</span>}</div>
                    </div>

                    <div className="dmrp-info-col dmrp-info-col-wide">
                      <div className="dmrp-info-label"><FaNotesMedical /> Chẩn đoán</div>
                      <div className="dmrp-info-value">
                        {hasRecord
                          ? <span className="dmrp-diagnosis">{appt.MedicalRecord.diagnosis}</span>
                          : <span className="dmrp-empty-text">Chưa có hồ sơ y tế</span>
                        }
                      </div>
                      {hasRecord && appt.MedicalRecord.prescription_json?.length > 0 && (
                        <div className="dmrp-rx-note"><FaPills /> {appt.MedicalRecord.prescription_json.length} loại thuốc</div>
                      )}
                    </div>

                    {hasRecord && appt.MedicalRecord.follow_up_date && (
                      <div className="dmrp-info-col">
                        <div className="dmrp-info-label"><FaClock /> Tái khám</div>
                        <div className="dmrp-followup-date">{formatDate(appt.MedicalRecord.follow_up_date)}</div>
                      </div>
                    )}
                  </div>

                  <div className="dmrp-card-footer">
                    <div className="dmrp-footer-left">
                      {!hasRecord && canEnter && (
                        <span className="dmrp-alert-note"><FaExclamationTriangle /> Cần nhập kết quả khám</span>
                      )}
                    </div>
                    <div className="dmrp-footer-actions">
                      <button className="dmrp-btn dmrp-btn-sm dmrp-btn-ghost" onClick={() => navigate(`/lich-hen/${appt.code}`)}>
                        <FaEye /> Lịch hẹn
                      </button>
                      {hasRecord ? (
                        <>
                          <button className="dmrp-btn dmrp-btn-sm dmrp-btn-view" onClick={() => navigate(`/ket-qua-kham/${appt.MedicalRecord.id}`)}>
                            <FaEye /> Xem hồ sơ
                          </button>
                          <button className="dmrp-btn dmrp-btn-sm dmrp-btn-edit" onClick={() => navigate(`/nhap-ket-qua/${appt.code}?record_id=${appt.MedicalRecord.id}`)}>
                            <FaEdit /> Cập nhật
                          </button>
                        </>
                      ) : canEnter ? (
                        <button className="dmrp-btn dmrp-btn-sm dmrp-btn-new" onClick={() => navigate(`/nhap-ket-qua/${appt.code}`)}>
                          <FaPlus /> Nhập hồ sơ
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB: TƯ VẤN */}
        {activeTab === 'consultations' && (
          <div className="dmrp-list">
            {consultLoading ? (
              <div className="dmrp-loading"><FaSpinner className="dmrp-spin" /><span>Đang tải...</span></div>
            ) : filteredConsultations.length === 0 ? (
              <div className="dmrp-empty"><FaExclamationTriangle /><h3>Không tìm thấy phiên tư vấn nào</h3><p>Thử thay đổi bộ lọc.</p></div>
            ) : filteredConsultations.map(c => {
              const cStatusMap = {
                pending:     { label: 'Chờ xác nhận', cls: 'dmrp-s-upcoming'   },
                confirmed:   { label: 'Đã xác nhận',  cls: 'dmrp-s-confirmed'  },
                in_progress: { label: 'Đang diễn ra', cls: 'dmrp-s-inprogress' },
                completed:   { label: 'Hoàn thành',   cls: 'dmrp-s-completed'  },
                cancelled:   { label: 'Đã hủy',       cls: 'dmrp-s-cancelled'  },
              };
              const cs = cStatusMap[c.status] || { label: c.status, cls: 'dmrp-s-default' };

              return (
                <div key={c.id} className="dmrp-card dmrp-card-consult">
                  <div className="dmrp-card-header">
                    <div className="dmrp-card-code">
                      {getConsultTypeIcon(c.type)}
                      {c.type === 'video' ? 'Video' : c.type === 'chat' ? 'Chat' : 'Tại viện'}
                      <span className="dmrp-card-id">#{c.id}</span>
                    </div>
                    <div className="dmrp-card-meta"><FaCalendarAlt /> {formatDateTime(c.appointment_time || c.created_at)}</div>
                    <span className={`dmrp-badge ${cs.cls}`}>{cs.label}</span>
                  </div>

                  <div className="dmrp-card-body">
                    <div className="dmrp-info-col">
                      <div className="dmrp-info-label"><FaUserInjured /> Bệnh nhân</div>
                      <div className="dmrp-patient-name">{c.Patient?.user?.full_name || c.Patient?.User?.full_name || 'N/A'}</div>
                    </div>
                    <div className="dmrp-info-col">
                      <div className="dmrp-info-label"><FaClipboardList /> Gói tư vấn</div>
                      <div className="dmrp-info-value">{c.ConsultationPricing?.package_name || 'Tư vấn thường'}</div>
                    </div>
                    <div className="dmrp-info-col">
                      <div className="dmrp-info-label"><FaClock /> Thời lượng</div>
                      <div className="dmrp-info-value">{c.duration_minutes ? `${c.duration_minutes} phút` : <span className="dmrp-empty-text">N/A</span>}</div>
                    </div>
                    {c.ConsultationFeedback && (
                      <div className="dmrp-info-col">
                        <div className="dmrp-info-label">Đánh giá</div>
                        <div className="dmrp-rating">{'⭐'.repeat(c.ConsultationFeedback.rating)} ({c.ConsultationFeedback.rating}/5)</div>
                      </div>
                    )}
                  </div>

                  <div className="dmrp-card-footer">
                    <div className="dmrp-footer-left" />
                    <div className="dmrp-footer-actions">
                      <button className="dmrp-btn dmrp-btn-sm dmrp-btn-view" onClick={() => navigate(`/tu-van/${c.id}`)}>
                        <FaEye /> Xem chi tiết
                      </button>
                      {c.status === 'in_progress' && (
                        <button className="dmrp-btn dmrp-btn-sm dmrp-btn-join" onClick={() => navigate(c.type === 'video' ? `/tu-van/${c.id}/video` : `/tu-van/${c.id}/chat`)}>
                          {c.type === 'video' ? <FaVideo /> : <FaComments />} Vào phòng
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default DoctorMedicalRecordsPage;