import { GradeCurriculum } from '../types/physics';

export const CURRICULUM_DATA: GradeCurriculum[] = [
  {
    grade: 10,
    bookSeries: 'Kết nối tri thức với cuộc sống (GDPT 2018)',
    chapters: [
      {
        id: '10-c1',
        semester: 1,
        title: 'Mở đầu — Đối tượng, phương pháp nghiên cứu và Sai số phép đo',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '10-c1-l1',
            title: 'Làm quen với Vật lý và phương pháp thực nghiệm',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Nêu được đối tượng nghiên cứu của Vật lý học và vai trò trong khoa học công nghệ.',
              'Thực hiện các bước của phương pháp thực nghiệm: Quan sát → Giả thuyết → Thí nghiệm → Kết luận.',
            ],
            experimentIds: ['co-01'],
            sim3dIds: [],
          },
          {
            id: '10-c1-l2',
            title: 'Thực hành đo chiều dài, thời gian và tính sai số phép đo',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Sử dụng đúng thước thẳng, thước cặp, panme và cổng quang điện.',
              'Tính được giá trị trung bình, sai số ngẫu nhiên, sai số dụng cụ và sai số tỉ đối.',
            ],
            experimentIds: ['co-02', 'co-03', 'co-04'],
            sim3dIds: [],
          },
        ],
      },
      {
        id: '10-c2',
        semester: 1,
        title: 'Động học — Mô tả chuyển động và Chuyển động biến đổi',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '10-c2-l1',
            title: 'Độ dịch chuyển, quãng đường, tốc độ và vận tốc',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Phân biệt được quãng đường đi được và độ dịch chuyển.',
              'Đọc và phân tích được độ dốc của đồ thị độ dịch chuyển – thời gian (d – t).',
            ],
            experimentIds: ['co-05', 'co-07'],
            sim3dIds: [],
          },
          {
            id: '10-c2-l2',
            title: 'Gia tốc, chuyển động biến đổi đều và đồ thị vận tốc – thời gian',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Thiết lập và vận dụng các công thức chuyển động thẳng biến đổi đều.',
              'Tính độ dịch chuyển từ diện tích dưới đường đồ thị v – t.',
            ],
            experimentIds: ['co-06', 'co-08'],
            sim3dIds: [],
          },
          {
            id: '10-c2-l3',
            title: 'Sự rơi tự do và Chuyển động ném',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Phân tích chuyển động ném ngang, ném xiên thành hai thành phần độc lập.',
              'Đo thực nghiệm gia tốc rơi tự do g.',
            ],
            experimentIds: ['co-09', 'co-10', 'co-11'],
            sim3dIds: ['3d-01'],
          },
        ],
      },
      {
        id: '10-c3',
        semester: 1,
        title: 'Động lực học — Ba định luật Newton, Lực ma sát và Moment lực',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '10-c3-l1',
            title: 'Tổng hợp, phân tích lực và Ba định luật Newton',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Tổng hợp lực theo quy tắc hình bình hành và phân tích lực trên mặt phẳng nghiêng.',
              'Phát biểu và vận dụng Định luật I, II, III Newton giải thích hiện tượng thực tế.',
            ],
            experimentIds: ['co-12', 'co-13', 'co-14', 'co-15', 'co-27'],
            sim3dIds: ['3d-03'],
          },
          {
            id: '10-c3-l2',
            title: 'Một số lực trong thực tiễn: Trọng lực, Ma sát, Lực cản',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Phân biệt ma sát nghỉ và ma sát trượt, xác định điều kiện trượt trên mặt phẳng nghiêng.',
            ],
            experimentIds: ['co-16', 'co-17', 'co-28'],
            sim3dIds: ['3d-02'],
          },
          {
            id: '10-c3-l3',
            title: 'Moment lực và Cân bằng của vật rắn',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Phát biểu quy tắc moment lực và điều kiện cân bằng tổng quát của vật rắn.',
            ],
            experimentIds: ['co-20', 'co-21', 'co-32'],
            sim3dIds: ['3d-04'],
          },
        ],
      },
      {
        id: '10-c4',
        semester: 2,
        title: 'Năng lượng, Công, Công suất và Động lượng',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '10-c4-l1',
            title: 'Công cơ học, Công suất, Động năng, Thế năng và Bảo toàn cơ năng',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Tính công và công suất cơ học trong các trường hợp lực hợp góc α.',
              'Kiểm chứng định luật bảo toàn cơ năng trong trọng trường.',
            ],
            experimentIds: ['co-22', 'co-23', 'co-29', 'co-30'],
            sim3dIds: [],
          },
          {
            id: '10-c4-l2',
            title: 'Động lượng, Định luật bảo toàn động lượng và Va chạm',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Phân biệt va chạm đàn hồi và va chạm mềm thông qua bảo toàn động lượng và động năng.',
            ],
            experimentIds: ['co-24', 'co-31'],
            sim3dIds: [],
          },
        ],
      },
      {
        id: '10-c5',
        semester: 2,
        title: 'Chuyển động tròn và Biến dạng của vật rắn',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '10-c5-l1',
            title: 'Chuyển động tròn đều, Gia tốc và Lực hướng tâm',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Vận dụng công thức tốc độ góc, tốc độ dài, gia tốc và lực hướng tâm.',
            ],
            experimentIds: ['co-25', 'co-26'],
            sim3dIds: [],
          },
          {
            id: '10-c5-l2',
            title: 'Biến dạng đàn hồi và Định luật Hooke',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Xác định độ cứng lò xo k qua thí nghiệm đo độ dãn theo lực tác dụng.',
            ],
            experimentIds: ['co-18', 'co-19'],
            sim3dIds: [],
          },
        ],
      },
      {
        id: '10-cd',
        semester: 'Chuyên đề',
        title: 'Chuyên đề học tập Vật lý 10 (Vật lý trong một số ngành nghề & Trái Đất)',
        knowledgeType: 'chuyen-de',
        lessons: [
          {
            id: '10-cd-l1',
            title: 'Chuyên đề: Quỹ đạo hành tinh, Định luật Kepler và Vệ tinh',
            knowledgeType: 'chuyen-de',
            objectives: [
              'Mô tả chuyển động hành tinh quanh Mặt Trời theo định luật Kepler và lực hấp dẫn.',
            ],
            experimentIds: ['qh-04', 'qh-10'],
            sim3dIds: ['3d-19'],
          },
          {
            id: '10-cd-l2',
            title: 'Ôn tập nền tảng Quang học hình học (Phản xạ, Khúc xạ, Thấu kính)',
            knowledgeType: 'on-tap',
            objectives: [
              'Hệ thống hóa kiến thức quang học THCS làm nền tảng cho giao thoa ánh sáng lớp 11.',
            ],
            experimentIds: ['qh-01', 'qh-02', 'qh-03', 'qh-07', 'qh-08', 'qh-09'],
            sim3dIds: ['3d-20'],
          },
        ],
      },
    ],
  },
  {
    grade: 11,
    bookSeries: 'Kết nối tri thức với cuộc sống (GDPT 2018)',
    chapters: [
      {
        id: '11-c1',
        semester: 1,
        title: 'Dao động — Dao động điều hòa, Con lắc và Cộng hưởng',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '11-c1-l1',
            title: 'Mô tả dao động điều hòa, Li độ – Vận tốc – Gia tốc và Vectơ quay',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Đọc các thông số A, T, f, ω, φ từ đồ thị x–t, v–t, a–t và giản đồ vectơ quay.',
            ],
            experimentIds: ['ds-01', 'ds-04', 'ds-05', 'ds-17'],
            sim3dIds: ['3d-07'],
          },
          {
            id: '11-c1-l2',
            title: 'Động lực học và Năng lượng của Con lắc lò xo, Con lắc đơn',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Khảo sát sự biến thiên động năng, thế năng và tính chu kỳ con lắc lò xo, con lắc đơn.',
            ],
            experimentIds: ['ds-02', 'ds-03', 'ds-06', 'ds-22'],
            sim3dIds: ['3d-05', '3d-06'],
          },
          {
            id: '11-c1-l3',
            title: 'Dao động tắt dần, Dao động cưỡng bức và Cộng hưởng',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Giải thích điều kiện xảy ra cộng hưởng cơ, phân tích ứng dụng và tác hại.',
            ],
            experimentIds: ['ds-07', 'ds-08'],
            sim3dIds: [],
          },
        ],
      },
      {
        id: '11-c2',
        semester: 1,
        title: 'Sóng — Sóng cơ, Sóng âm, Sóng điện từ, Giao thoa và Sóng dừng',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '11-c2-l1',
            title: 'Mô tả sóng, Sóng ngang, Sóng dọc và Sóng âm',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Phân biệt sóng ngang và sóng dọc; liên hệ bước sóng, tần số, tốc độ truyền sóng.',
            ],
            experimentIds: ['ds-09', 'ds-10', 'ds-13', 'ds-18'],
            sim3dIds: [],
          },
          {
            id: '11-c2-l2',
            title: 'Sóng điện từ và Giao thoa ánh sáng khe Young',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Mô tả bản chất sóng điện từ và đo bước sóng ánh sáng bằng thí nghiệm giao thoa khe Young.',
            ],
            experimentIds: ['ds-15', 'ds-16', 'ds-21'],
            sim3dIds: ['3d-10'],
          },
          {
            id: '11-c2-l3',
            title: 'Giao thoa sóng cơ và Sóng dừng',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Xác định vị trí cực đại, cực tiểu giao thoa và điều kiện hình thành sóng dừng.',
            ],
            experimentIds: ['ds-11', 'ds-12', 'ds-14', 'ds-19', 'ds-20'],
            sim3dIds: ['3d-08', '3d-09'],
          },
        ],
      },
      {
        id: '11-c3',
        semester: 2,
        title: 'Điện trường — Định luật Coulomb, Điện thế và Tụ điện',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '11-c3-l1',
            title: 'Định luật Coulomb và Cường độ điện trường',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Vận dụng định luật Coulomb và nguyên lý chồng chất điện trường, vẽ đường sức điện.',
            ],
            experimentIds: ['dh-01', 'dh-02', 'dh-11'],
            sim3dIds: ['3d-11'],
          },
          {
            id: '11-c3-l2',
            title: 'Điện trường đều, Điện thế, Hiệu điện thế và Chuyển động điện tích',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Tính công lực điện và khảo sát quỹ đạo hạt mang điện trong điện trường đều.',
            ],
            experimentIds: ['dh-03', 'dh-04', 'dh-12'],
            sim3dIds: ['3d-11'],
          },
          {
            id: '11-c3-l3',
            title: 'Tụ điện và Năng lượng điện trường',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Tính điện dung, năng lượng tụ điện và khảo sát ghép tụ nối tiếp, song song.',
            ],
            experimentIds: ['dh-05', 'dh-06', 'dh-18'],
            sim3dIds: [],
          },
        ],
      },
      {
        id: '11-c4',
        semester: 2,
        title: 'Dòng điện và Mạch điện — Định luật Ohm và Suất điện động',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '11-c4-l1',
            title: 'Cường độ dòng điện, Điện trở và Đặc tuyến Vôn–Ampe',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'So sánh đường đặc tuyến I–U của điện trở thuần và đèn sợi đốt.',
            ],
            experimentIds: ['dh-07', 'dh-08', 'dh-13', 'dh-14', 'dh-17'],
            sim3dIds: [],
          },
          {
            id: '11-c4-l2',
            title: 'Suất điện động, Điện trở trong, Định luật Ohm toàn mạch và Công suất',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Đo suất điện động và điện trở trong của pin; phân tích công suất và hiệu suất mạch điện.',
            ],
            experimentIds: ['dh-09', 'dh-15'],
            sim3dIds: [],
          },
        ],
      },
      {
        id: '11-cd',
        semester: 'Chuyên đề',
        title: 'Chuyên đề học tập Vật lý 11 & Mở rộng',
        knowledgeType: 'chuyen-de',
        lessons: [
          {
            id: '11-cd-l1',
            title: 'Chuyên đề: Ghép tụ điện, Mạch phân áp và Mạch cầu điện trở',
            knowledgeType: 'chuyen-de',
            objectives: [
              'Thiết kế mạch phân áp và dùng cầu Wheatstone đo chính xác điện trở.',
            ],
            experimentIds: ['dh-06', 'dh-10', 'dh-16'],
            sim3dIds: [],
          },
          {
            id: '11-cd-l2',
            title: 'Khám phá mở rộng: Con lắc kép hỗn loạn (Chaos)',
            knowledgeType: 'mo-rong',
            objectives: [
              'Nhận biết sự nhạy cảm với điều kiện đầu trong hệ dao động phi tuyến.',
            ],
            experimentIds: ['qh-05'],
            sim3dIds: [],
          },
        ],
      },
    ],
  },
  {
    grade: 12,
    bookSeries: 'Kết nối tri thức với cuộc sống (GDPT 2018)',
    chapters: [
      {
        id: '12-c1',
        semester: 1,
        title: 'Vật lý nhiệt — Mô hình động học phân tử, Nội năng và Chuyển thể',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '12-c1-l1',
            title: 'Cấu trúc chất, Chuyển động nhiệt và Thang nhiệt độ',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Mô tả cấu trúc phân tử 3 thể rắn, lỏng, khí; chuyển đổi thang nhiệt độ °C và K.',
            ],
            experimentIds: ['nh-01', 'nh-02', 'nh-08'],
            sim3dIds: ['3d-15'],
          },
          {
            id: '12-c1-l2',
            title: 'Nội năng và Định luật I Nhiệt động lực học',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Vận dụng hệ thức ΔU = A + Q với quy ước dấu chuẩn.',
            ],
            experimentIds: ['nh-04', 'nh-11'],
            sim3dIds: ['3d-16'],
          },
          {
            id: '12-c1-l3',
            title: 'Nhiệt dung riêng, Nhiệt nóng chảy riêng và Nhiệt hóa hơi riêng',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Thực hành đo nhiệt dung riêng, phân tích đồ thị nhiệt độ – thời gian khi chuyển thể.',
            ],
            experimentIds: ['nh-03', 'nh-09', 'nh-10'],
            sim3dIds: [],
          },
        ],
      },
      {
        id: '12-c2',
        semester: 1,
        title: 'Khí lí tưởng — Các đẳng quá trình và Phương trình trạng thái',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '12-c2-l1',
            title: 'Định luật Boyle (Đẳng nhiệt) và Định luật Charles (Đẳng áp)',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Thiết lập và kiểm chứng thực nghiệm các đường đẳng nhiệt, đẳng áp, đẳng tích.',
            ],
            experimentIds: ['nh-05', 'nh-06', 'nh-13'],
            sim3dIds: ['3d-16'],
          },
          {
            id: '12-c2-l2',
            title: 'Phương trình trạng thái khí lí tưởng và Áp suất động học phân tử',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Vận dụng pV = nRT và liên hệ áp suất khí với động năng trung bình của phân tử.',
            ],
            experimentIds: ['nh-07', 'nh-12'],
            sim3dIds: ['3d-15'],
          },
        ],
      },
      {
        id: '12-c3',
        semester: 2,
        title: 'Từ trường, Cảm ứng điện từ và Dòng điện xoay chiều',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '12-c3-l1',
            title: 'Từ trường, Đường sức từ và Lực từ tác dụng lên dây dẫn mang dòng điện',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Xác định chiều và độ lớn cảm ứng từ, lực từ F = B·I·l·sinα.',
            ],
            experimentIds: ['tt-01', 'tt-02', 'tt-08', 'tt-09'],
            sim3dIds: ['3d-12'],
          },
          {
            id: '12-c3-l2',
            title: 'Từ thông, Hiện tượng cảm ứng điện từ (Faraday – Lenz)',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Giải thích chiều dòng điện cảm ứng theo định luật Lenz và tính suất điện động cảm ứng.',
            ],
            experimentIds: ['tt-04', 'tt-11'],
            sim3dIds: [],
          },
          {
            id: '12-c3-l3',
            title: 'Máy phát điện xoay chiều, Giá trị hiệu dụng và Máy biến áp',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Giải thích nguyên tắc máy phát điện xoay chiều và vai trò máy biến áp trong truyền tải điện.',
            ],
            experimentIds: ['tt-05', 'tt-06', 'tt-10'],
            sim3dIds: ['3d-13', '3d-14'],
          },
        ],
      },
      {
        id: '12-c4',
        semester: 2,
        title: 'Vật lý hạt nhân — Cấu trúc, Phóng xạ và Năng lượng hạt nhân',
        knowledgeType: 'chinh-khoa',
        lessons: [
          {
            id: '12-c4-l1',
            title: 'Cấu trúc hạt nhân, Đồng vị, Độ hụt khối và Năng lượng liên kết',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Tính độ hụt khối, năng lượng liên kết riêng và so sánh độ bền vững hạt nhân.',
            ],
            experimentIds: ['hn-01', 'hn-02', 'hn-06', 'hn-07'],
            sim3dIds: ['3d-17'],
          },
          {
            id: '12-c4-l2',
            title: 'Hiện tượng phóng xạ và Định luật phóng xạ',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Phân biệt bản chất tia α, β, γ và vận dụng công thức chu kỳ bán rã.',
            ],
            experimentIds: ['hn-03', 'hn-04', 'hn-08', 'hn-09'],
            sim3dIds: ['3d-18'],
          },
          {
            id: '12-c4-l3',
            title: 'Phản ứng phân hạch, Nhiệt hạch và An toàn phóng xạ',
            knowledgeType: 'chinh-khoa',
            objectives: [
              'Mô tả cơ chế phản ứng phân hạch dây chuyền, nhiệt hạch và ứng dụng hòa bình.',
            ],
            experimentIds: ['hn-05', 'hn-10'],
            sim3dIds: [],
          },
        ],
      },
      {
        id: '12-cd',
        semester: 'Chuyên đề',
        title: 'Chuyên đề học tập Vật lý 12 & Khám phá mở rộng',
        knowledgeType: 'chuyen-de',
        lessons: [
          {
            id: '12-cd-l1',
            title: 'Chuyên đề: Dòng điện xoay chiều R-L-C, Lực Lorentz và Máy gia tốc',
            knowledgeType: 'chuyen-de',
            objectives: [
              'Phân tích giản đồ Fresnel mạch RLC và chuyển động hạt mang điện trong từ trường Cyclotron.',
            ],
            experimentIds: ['tt-03', 'tt-07', 'tt-12', 'qh-06'],
            sim3dIds: ['3d-12'],
          },
        ],
      },
    ],
  },
];
