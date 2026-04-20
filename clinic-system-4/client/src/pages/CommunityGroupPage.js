// client/src/pages/CommunityGroupPage.jsx
// ───────────────────────────────────────────────────────
// Trang chi tiết nhóm:
// - Thông tin nhóm, bác sĩ phụ trách
// - Danh sách bài đăng (chỉ approved)
// - CTA: Join/Leave nhóm, Đăng bài (chỉ member)
// - Xử lý SENSITIVE_KEYWORDS → show nút "Đặt lịch tư vấn"
// - Xử lý EMERGENCY_KEYWORDS → show popup Video Call
// ───────────────────────────────────────────────────────

import React, { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AuthContext } from '../contexts/AuthContext';
import communityService from '../services/communityService';
import './CommunityGroupPage.css';

const CommunityGroupPage = () => {
  const navigate = useNavigate();
  const { slug } = useParams();
  const { user, isAuthenticated } = useContext(AuthContext);

  // STATE
  const [group, setGroup] = useState(null);
  const [posts, setPosts] = useState([]);
  const [membershipStatus, setMembershipStatus] = useState(null); // null | 'joined' | 'pending' | 'banned'
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(false);
  const [showPostModal, setShowPostModal] = useState(false);
  const [showEmergencyPopup, setShowEmergencyPopup] = useState(false);
  const [emergencyMessage, setEmergencyMessage] = useState('');
  const [page, setPage] = useState(1);
  const [totalPosts, setTotalPosts] = useState(0);

  const POSTS_LIMIT = 10;

  // FETCH group info
  useEffect(() => {
    const fetchGroup = async () => {
      try {
        setLoading(true);
        const response = await communityService.getGroupBySlug(slug);
        
        // Axios bọc dữ liệu trong response.data, backend của bạn lại trả về object có chứa data
        const groupData = response.data.data ? response.data.data : response.data; 
        
        setGroup(groupData);
        setMembershipStatus(groupData.membershipStatus);
      } catch (error) {
        console.error('Lỗi tải nhóm:', error);
        // Redirect về home nếu không tìm thấy
        if (error.response?.status === 404) {
          navigate('/cong-dong');
        }
      } finally {
        setLoading(false);
      }
    };
    fetchGroup();
  }, [slug, navigate]);

  // FETCH posts
  useEffect(() => {
    if (!group) return;

    const fetchPosts = async () => {
      try {
        setPostsLoading(true);
        const response = await communityService.getGroupPosts(group.id, {
          page: 1,
          limit: POSTS_LIMIT
        });
        setPosts(response.data.posts);
        setTotalPosts(response.data.total);
      } catch (error) {
        console.error('Lỗi tải bài đăng:', error);
      } finally {
        setPostsLoading(false);
      }
    };
    fetchPosts();
  }, [group]);

  // HANDLE: Join nhóm
  const handleJoinGroup = async () => {
    if (!isAuthenticated) {
      navigate('/dang-nhap');
      return;
    }

    try {
      const response = await communityService.joinGroup(group.id, '');
      setMembershipStatus(response.data.status);
      alert(response.data.message);
    } catch (error) {
      alert(error.response?.data?.message || 'Lỗi tham gia nhóm');
    }
  };

  // HANDLE: Rời nhóm
  const handleLeaveGroup = async () => {
    if (!window.confirm('Bạn chắc chắn muốn rời nhóm này?')) return;

    try {
      await communityService.leaveGroup(group.id);
      setMembershipStatus(null);
      alert('✓ Đã rời nhóm');
    } catch (error) {
      alert(error.response?.data?.message || 'Lỗi rời nhóm');
    }
  };

  // Điều kiện hiển thị nút đăng bài: chỉ active member
  const canPost = membershipStatus?.role && ['owner', 'moderator', 'member'].includes(membershipStatus?.role) && membershipStatus?.status === 'active';

  if (loading) {
    return (
      <div className="loading-container">
        <div className="spinner"></div>
        <p>Đang tải thông tin nhóm...</p>
      </div>
    );
  }

  if (!group) {
    return (
      <div className="empty-state">
        <p>😔 Không tìm thấy nhóm</p>
        <button className="btn-primary" onClick={() => navigate('/cong-dong')}>
          Quay lại danh sách
        </button>
      </div>
    );
  }

  const totalPages = Math.ceil(totalPosts / POSTS_LIMIT);

  return (
    <div className="community-group-page">
      {/* HEADER: Group info */}
      <div className="group-header">
        <div
          className="group-header-cover"
          style={{
            backgroundImage: group.cover_image
              ? `url(${group.cover_image})`
              : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
          }}
        >
          <div className="group-header-overlay"></div>
        </div>

        <div className="group-header-content">
          <h1>
            {group.icon} {group.name}
          </h1>
          <div className="group-badges">
            <span className={`badge ${group.type}`}>
              {group.type === 'official' ? '✅ Chính Thức' : '👥 Cộng Đồng'}
            </span>
            <span className="badge privacy">
              {group.privacy === 'public' && '🔓 Công khai'}
              {group.privacy === 'private' && '🔒 Riêng tư'}
              {group.privacy === 'invite_only' && '📨 Chỉ qua lời mời'}
            </span>
          </div>

          <p className="group-description">{group.description}</p>

          {/* Stats */}
          <div className="group-stats-bar">
            <span>👥 {group.members_count} thành viên</span>
            <span>📝 {group.posts_count} bài đăng</span>
            <span>
              👨‍⚕️{' '}
              {group.doctor?.user?.full_name || 'Chưa có bác sĩ'}
            </span>
          </div>

          {/* CTA: Join/Leave */}
          <div className="group-actions">
            {!membershipStatus ? (
              <button className="btn-primary btn-lg" onClick={handleJoinGroup}>
                Tham Gia Nhóm
              </button>
            ) : membershipStatus?.status === 'banned' ? (
              <button className="btn-disabled" disabled>
                ❌ Bạn đã bị cấm khỏ nhóm
              </button>
            ) : membershipStatus?.status === 'muted' ? (
              <button className="btn-warning" disabled>
                🔇 Bạn đang bị hạn chế đăng bài
              </button>
            ) : (
              <button className="btn-secondary" onClick={handleLeaveGroup}>
                Rời Nhóm
              </button>
            )}

            {canPost && (
              <button className="btn-primary" onClick={() => setShowPostModal(true)}>
                ✍️ Đăng Bài
              </button>
            )}
          </div>
        </div>
      </div>

      {/* DOCTOR INFO CARD */}
      {group.doctor && (
        <div className="doctor-info-card">
          <img
            src={group.doctor.user?.avatar_url || '/default-avatar.png'}
            alt={group.doctor.user?.full_name}
            className="doctor-avatar-lg"
          />
          <div className="doctor-details">
            <h3>Bác sĩ Phụ Trách</h3>
            <p className="doctor-name">{group.doctor.user?.full_name}</p>
            <p className="doctor-speciality">{group.doctor.speciality}</p>
            <p className="doctor-bio">{group.doctor.bio || 'Không có thông tin'}</p>
            <button className="btn-secondary">📞 Đặt Lịch Tư Vấn</button>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <div className="group-content">
        <div className="posts-section">
          <h2>📝 Bài Đăng Gần Đây</h2>

          {postsLoading ? (
            <div className="loading-container">
              <div className="spinner"></div>
              <p>Đang tải bài đăng...</p>
            </div>
          ) : !posts || posts.length === 0 ? (
            <div className="empty-state">
              <p>Chưa có bài đăng nào trong nhóm</p>
              {canPost && (
                <button
                  className="btn-primary"
                  onClick={() => setShowPostModal(true)}
                >
                  Hãy là người đầu tiên đăng bài
                </button>
              )}
            </div>
          ) : (
            <>
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  group={group}
                  onEmergency={(msg) => {
                    setEmergencyMessage(msg);
                    setShowEmergencyPopup(true);
                  }}
                />
              ))}

              {/* PAGINATION */}
              {totalPages > 1 && (
                <div className="pagination">
                  <button className="btn-secondary" disabled={page === 1}>
                    ← Trang Trước
                  </button>
                  <span className="pagination-info">
                    Trang {page} / {totalPages}
                  </span>
                  <button className="btn-secondary" disabled={page === totalPages}>
                    Trang Sau →
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* SIDEBAR: Members, Info */}
        <aside className="group-sidebar">
          <div className="sidebar-card">
            <h3>ℹ️ Quy Tắc Nhóm</h3>
            <p>
              ✅ Tôn trọng mọi thành viên
              <br />
              ✅ Không spam hoặc quảng cáo
              <br />
              ✅ Không chia sẻ thông tin cá nhân
              <br />
              ✅ Tuân theo hướng dẫn bác sĩ
            </p>
          </div>

          <div className="sidebar-card">
            <h3>⚠️ Lưu Ý Quan Trọng</h3>
            <p>
              Nội dung trong nhóm mang tính <strong>tham khảo</strong>, không thay
              thế lời khuyên của bác sĩ. Vui lòng liên hệ bác sĩ để được chẩn đoán
              và điều trị chính xác.
            </p>
          </div>

          <div className="sidebar-card">
            <h3>👥 Thành Viên</h3>
            <p>{group.members_count} thành viên đang tham gia</p>
          </div>
        </aside>
      </div>

      {/* MODAL: Đăng bài */}
      {showPostModal && canPost && (
        <CreatePostModal
          groupId={group.id}
          onClose={() => setShowPostModal(false)}
          onSuccess={() => {
            setShowPostModal(false);
            // Reload posts
          }}
          onEmergency={(msg) => {
            setEmergencyMessage(msg);
            setShowEmergencyPopup(true);
            setShowPostModal(false);
          }}
        />
      )}

      {/* POPUP: Emergency */}
      {showEmergencyPopup && (
        <EmergencyPopup
          message={emergencyMessage}
          onClose={() => setShowEmergencyPopup(false)}
          onVideoCall={() => {
            navigate('/tư-vấn-video');
          }}
        />
      )}
    </div>
  );
};

// ───────────────────────────────────────────────────────
// COMPONENT: PostCard
// ───────────────────────────────────────────────────────
const PostCard = ({ post, group, onEmergency }) => {
  const SENSITIVE_KEYWORDS = [
    'đơn thuốc', 'liều lượng', 'liều dùng', 'mg/kg', 'ml/ngày',
    'xét nghiệm', 'kết quả xét nghiệm', 'x-quang', 'siêu âm', 'mri', 'ct scan',
    'chẩn đoán', 'phác đồ điều trị'
  ];

  const EMERGENCY_KEYWORDS = [
    'đau thắt ngực', 'khó thở', 'mất ý thức', 'ngất xỉu',
    'sốt cao co giật', 'xuất huyết', 'liệt nửa người', 'đột quỵ'
  ];

  const checkEmergency = (text) => {
    const lower = text.toLowerCase();
    return EMERGENCY_KEYWORDS.some((kw) => lower.includes(kw));
  };

  const checkSensitive = (text) => {
    const lower = text.toLowerCase();
    return SENSITIVE_KEYWORDS.some((kw) => lower.includes(kw));
  };

  const hasEmergency = post.has_emergency_content || checkEmergency(post.content);
  const hasSensitive = post.has_sensitive_content || checkSensitive(post.content);

  if (hasEmergency) {
    onEmergency(
      `⚠️ CẢNH BÁO: Bài đăng chứa từ khóa khẩn cấp. Vui lòng liên hệ bác sĩ ngay hoặc gọi 911!`
    );
  }

  return (
    <div className={`post-card ${hasEmergency ? 'emergency' : ''}`}>
      {/* Author info */}
      <div className="post-header">
        <img
          src={post.author?.avatar_url || '/default-avatar.png'}
          alt={post.author?.full_name}
          className="author-avatar"
        />
        <div className="author-info">
          <h4>{post.author?.full_name}</h4>
          <span className="post-time">
            {new Date(post.created_at).toLocaleString('vi-VN')}
          </span>
          {post.author?.role === 'doctor' && (
            <span className="badge-doctor">👨‍⚕️ Bác sĩ</span>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="post-content">
        <p>{post.content}</p>

        {/* Images */}
        {post.images && post.images.length > 0 && (
          <div className="post-images">
            {post.images.map((img, idx) => (
              <img key={idx} src={img} alt={`Ảnh ${idx + 1}`} />
            ))}
          </div>
        )}
      </div>

      {/* Disclaimer */}
      <div className="post-disclaimer">
        ⓘ Nội dung mang tính tham khảo, không thay thế bác sĩ
      </div>

      {/* Nút đặt lịch nếu có từ khóa nhạy cảm */}
      {hasSensitive && (
        <div className="post-action-bar">
          <button className="btn-secondary">
            📞 Đặt Lịch Tư Vấn Với Bác Sĩ
          </button>
        </div>
      )}

      {/* Stats */}
      <div className="post-stats">
        <span>❤️ {post.likes_count}</span>
        <span>💬 {post.comments_count} bình luận</span>
      </div>
    </div>
  );
};

// ───────────────────────────────────────────────────────
// COMPONENT: CreatePostModal
// ───────────────────────────────────────────────────────
const CreatePostModal = ({ groupId, onClose, onSuccess, onEmergency }) => {
  const [content, setContent] = useState('');
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const EMERGENCY_KEYWORDS = [
    'đau thắt ngực', 'khó thở', 'mất ý thức', 'ngất xỉu',
    'sốt cao co giật', 'xuất huyết', 'liệt nửa người', 'đột quỵ'
  ];

  const checkEmergency = (text) => {
    const lower = text.toLowerCase();
    return EMERGENCY_KEYWORDS.some((kw) => lower.includes(kw));
  };

  const handleImageSelect = (e) => {
    const files = Array.from(e.target.files);
    if (images.length + files.length > 5) {
      setError('Tối đa 5 ảnh cho mỗi bài');
      return;
    }
    // TODO: Upload ảnh, nhận URL
    // Tạm thời mock
    const newImages = files.map((f) => URL.createObjectURL(f));
    setImages([...images, ...newImages]);
  };

  const handleRemoveImage = (idx) => {
    setImages(images.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!content.trim()) {
      setError('Nội dung bài đăng không được trống');
      return;
    }

    // Check emergency keywords
    if (checkEmergency(content)) {
      onEmergency(
        `⚠️ CẢNH BÁO: Bài đăng của bạn chứa từ khóa khẩn cấp. Vui lòng liên hệ bác sĩ ngay hoặc gọi 911!`
      );
      return;
    }

    setLoading(true);
    try {
      await communityService.createPost(groupId, {
        content: content.trim(),
        images
      });
      alert('✓ Bài đăng thành công!');
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || 'Lỗi đăng bài');
      console.error('Lỗi:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Đăng Bài Mới</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          {error && <div className="error-message">{error}</div>}

          <div className="form-group">
            <label htmlFor="content">Nội Dung</label>
            <textarea
              id="content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Chia sẻ câu hỏi, kinh nghiệm..."
              rows="6"
              maxLength="2000"
            />
            <small>{content.length}/2000</small>
          </div>

          {/* Images */}
          <div className="form-group">
            <label>Ảnh (Tối đa 5 ảnh)</label>
            <div className="image-upload">
              {images.map((img, idx) => (
                <div key={idx} className="image-preview">
                  <img src={img} alt={`Preview ${idx}`} />
                  <button
                    type="button"
                    className="remove-image"
                    onClick={() => handleRemoveImage(idx)}
                  >
                    ✕
                  </button>
                </div>
              ))}
              {images.length < 5 && (
                <label className="image-upload-btn">
                  + Thêm Ảnh
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={handleImageSelect}
                    style={{ display: 'none' }}
                  />
                </label>
              )}
            </div>
          </div>

          {/* Disclaimer */}
          <div className="form-disclaimer">
            ✓ Tôi đồng ý rằng nội dung này mang tính tham khảo và không thay thế bác sĩ
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              disabled={loading}
            >
              Hủy
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={loading}
            >
              {loading ? 'Đang đăng...' : '✓ Đăng Bài'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ───────────────────────────────────────────────────────
// COMPONENT: EmergencyPopup
// ───────────────────────────────────────────────────────
const EmergencyPopup = ({ message, onClose, onVideoCall }) => {
  return (
    <div className="modal-overlay emergency-overlay" onClick={onClose}>
      <div className="emergency-popup" onClick={(e) => e.stopPropagation()}>
        <h2 className="emergency-title">⚠️ CẢNH BÁO KHẨN CẤP</h2>
        <p className="emergency-message">{message}</p>

        <div className="emergency-actions">
          <button className="btn-danger btn-lg" onClick={onVideoCall}>
            📞 Gọi Video Call Ngay
          </button>
          <button className="btn-secondary" onClick={onClose}>
            Đóng
          </button>
        </div>

        <p className="emergency-footer">
          Nếu có tình trạng nguy hiểm đến tính mạng, vui lòng gọi <strong>911</strong> ngay!
        </p>
      </div>
    </div>
  );
};

export default CommunityGroupPage;