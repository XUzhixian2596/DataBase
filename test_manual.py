import requests, json, sys
from datetime import datetime, timedelta

BASE = "http://localhost:3000/api"

def ok(name, resp, check=None):
    try: d = resp.json()
    except: d = resp.text
    ok = resp.ok if not check else check(d)
    status = "✅" if ok else "❌"
    print(f"  {status} {name}")
    if not ok:
        print(f"     HTTP {resp.status_code}: {str(d)[:120]}")
    return d

def fail(name, resp, expected_code):
    status = "✅" if resp.status_code == expected_code else "❌"
    print(f"  {status} {name} (预期={expected_code}, 实际={resp.status_code})")
    if resp.status_code != expected_code:
        print(f"     响应: {resp.text[:100]}")
    return resp

print("=" * 60)
print("📋 在线考试系统 — 全面功能检验")
print("=" * 60)

# ===== 1. 登录与注册 =====
print("\n📌 1. 登录与账号")
r = requests.post(f"{BASE}/auth/login", json={"username":"admin","password":"admin123","role":"admin"})
d = ok("管理员登录 admin/admin123", r)
TOKEN = d["token"]
AH = {"Authorization": f"Bearer {TOKEN}"}

r = requests.post(f"{BASE}/auth/login", json={"username":"teacher1","password":"teacher123","role":"teacher"})
ok("教师登录 teacher1/teacher123", r)

r = requests.post(f"{BASE}/auth/login", json={"username":"student1","password":"student123","role":"student"})
ok("学生登录 student1/student123", r)

r = requests.post(f"{BASE}/auth/register", json={"account":"newstu","password":"new123","real_name":"新同学","role":"student"})
ok("注册新学生 newstu", r, lambda d: d.get("user_id") == 5)

r = requests.post(f"{BASE}/auth/register", json={"account":"newstu","password":"new123","real_name":"重复","role":"student"})
fail("重复注册应报错", r, 400)

r = requests.post(f"{BASE}/auth/register", json={"account":"hacker","password":"hack123","real_name":"黑客","role":"admin"})
fail("禁止注册管理员", r, 403)

r = requests.put(f"{BASE}/users/profile", headers=AH, json={"real_name":"管理员","gender":"M","class_dept":"技术部"})
ok("修改管理员个人资料", r)

# ===== 2. 题库管理 =====
print("\n📌 2. 题库管理")

r = requests.get(f"{BASE}/questions", headers=AH)
d = ok("题目列表(分页)", r, lambda x: x["total"] == 4)  # one was deleted earlier
QID = d["questions"][0]["question_id"]

r = requests.get(f"{BASE}/questions?subject_id=1", headers=AH)
ok("按科目筛选题目", r, lambda x: x["total"] >= 2)

r = requests.get(f"{BASE}/questions?question_type=2", headers=AH)
ok("按题型筛选(多选)", r, lambda x: x["total"] == 1)

r = requests.post(f"{BASE}/questions", headers=AH, json={
    "subject_id": 1, "stem": "新增测试题？", "question_type": 3,
    "options": {"T":"正确","F":"错误"}, "correct_answer": "T",
    "default_score": 3, "difficulty": 1
})
ok("添加题目(判断)", r)

r = requests.put(f"{BASE}/questions/{QID}", headers=AH, json={"stem": "修改后的题干"})
ok("编辑题目", r)

r = requests.get(f"{BASE}/questions/{QID}", headers=AH)
ok("获取单题详情", r, lambda x: x.get("question_id") == QID)

# ===== 3. 科目管理 =====
print("\n📌 3. 科目管理")
r = requests.get(f"{BASE}/questions/subjects", headers=AH)
d = ok("科目列表", r, lambda x: len(x) >= 4)

r = requests.post(f"{BASE}/questions/subjects", headers=AH, json={"subject_name":"Python"})
ok("添加科目 Python", r)

r = requests.post(f"{BASE}/questions/subjects", headers=AH, json={"subject_name":"Python"})
fail("重复科目应报错", r, 400)

# ===== 4. 试卷管理 =====
print("\n📌 4. 试卷管理")
r = requests.get(f"{BASE}/papers", headers=AH)
ok("试卷列表", r)

r = requests.get(f"{BASE}/questions", headers=AH)
qdata = r.json()
qids = [q["question_id"] for q in qdata["questions"]]

r = requests.post(f"{BASE}/papers", headers=AH, json={
    "paper_name": "期中测试卷", "subject_id": 1,
    "duration_min": 60, "total_score": 100,
    "questions": [{"question_id": qids[0], "actual_score": 5}]
})
d = ok("创建试卷", r)
PID = d.get("id")

if PID:
    r = requests.get(f"{BASE}/papers/{PID}", headers=AH)
    ok("试卷详情", r, lambda x: x.get("paper_id") == PID)

    r = requests.put(f"{BASE}/papers/{PID}/status", headers=AH, json={"status": 0})
    ok("禁用试卷", r)

    r = requests.put(f"{BASE}/papers/{PID}/status", headers=AH, json={"status": 1})
    ok("启用试卷", r)

# ===== 5. 考试管理 =====
print("\n📌 5. 考试管理")
r = requests.get(f"{BASE}/exams", headers=AH)
ok("考试列表", r)

if PID:
    start = (datetime.now() + timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M")
    end = (datetime.now() + timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M")
    r = requests.post(f"{BASE}/exams", headers=AH, json={
        "paper_id": PID, "exam_name": "期中考试",
        "start_time": start, "end_time": end
    })
    d = ok("创建考试(未来时间)", r)
    EID = d.get("id")

    if EID:
        r = requests.get(f"{BASE}/exams", headers=AH)
        ok("考试列表(有数据)", r, lambda x: len(x) > 0)

# ===== 6. 用户管理 =====
print("\n📌 6. 用户管理")
r = requests.get(f"{BASE}/users", headers=AH)
ok("用户列表", r, lambda x: len(x) >= 3)

r = requests.post(f"{BASE}/users", headers=AH, json={
    "account": "newadmin", "password": "admin456",
    "real_name": "新管理员", "role": "admin"
})
ok("管理员添加用户", r)

r = requests.post(f"{BASE}/users/reset-password/2", headers=AH, json={"newPassword":"newpass123"})
ok("重置密码", r)

r = requests.delete(f"{BASE}/users/1", headers=AH)
fail("不能删除自己", r, 400)

r = requests.delete(f"{BASE}/users/5", headers=AH)
ok("可删除其他用户", r)

# ===== 7. 教师权限 =====
print("\n📌 7. 教师权限验证")
r = requests.post(f"{BASE}/auth/login", json={"username":"teacher1","password":"newpass123","role":"teacher"})
d = r.json()
T_H = {"Authorization": f"Bearer {d['token']}"}

r = requests.get(f"{BASE}/users", headers=T_H)
fail("教师不能查看用户", r, 403)

r = requests.get(f"{BASE}/questions/subjects", headers=T_H)
fail("教师不能管理科目", r, 403)

r = requests.get(f"{BASE}/questions", headers=T_H)
ok("教师可查看题库", r)

# ===== 8. 统计 =====
print("\n📌 8. 系统统计")
r = requests.get(f"{BASE}/stats")
ok("公开统计接口", r, lambda x: "totalUsers" in x)

# ===== 9. 边界 =====
print("\n📌 9. 边界校验")
r = requests.post(f"{BASE}/auth/register", json={"account":"","password":"","real_name":"","role":"student"})
fail("空字段注册应报错", r, 400)

r = requests.post(f"{BASE}/auth/login", json={"username":"nonexist","password":"x","role":"student"})
fail("不存在的用户登录", r, 401)

r = requests.post(f"{BASE}/auth/login", json={"username":"admin","password":"wrong","role":"admin"})
fail("错误密码登录", r, 401)

print("\n" + "=" * 60)
print("✅ 检验完成")
print("=" * 60)
