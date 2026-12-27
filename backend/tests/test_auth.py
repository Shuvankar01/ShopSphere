def test_register_user(client):
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test User",
            "email": "test@example.com",
            "password": "testpassword123",
            "role": "customer"
        }
    )
    assert response.status_code == 200
    data = response.json()
    assert data["user"]["email"] == "test@example.com"
    assert "access_token" in data

def test_register_existing_user(client):
    # First registration
    client.post(
        "/api/auth/register",
        json={
            "full_name": "Test User",
            "email": "test_existing@example.com",
            "password": "testpassword123",
        }
    )
    
    # Second registration with same email
    response = client.post(
        "/api/auth/register",
        json={
            "full_name": "Another User",
            "email": "test_existing@example.com",
            "password": "newpassword123",
        }
    )
    assert response.status_code == 409
    assert response.json()["detail"] == "User with this email already exists"

def test_login_success(client):
    client.post(
        "/api/auth/register",
        json={
            "full_name": "Login User",
            "email": "login@example.com",
            "password": "testpassword123",
        }
    )
    
    response = client.post(
        "/api/auth/login",
        json={
            "email": "login@example.com",
            "password": "testpassword123"
        }
    )
    assert response.status_code == 200
    data = response.json()
    assert data["user"]["email"] == "login@example.com"
    assert "access_token" in data

def test_login_failure(client):
    response = client.post(
        "/api/auth/login",
        json={
            "email": "nonexistent@example.com",
            "password": "wrongpassword"
        }
    )
    assert response.status_code == 401


def test_profile_update_duplicate_email_and_protected_fields(client):
    r1 = client.post(
        "/api/auth/register",
        json={
            "full_name": "First User",
            "email": "first.profile@example.com",
            "password": "testpassword123",
        },
    )
    assert r1.status_code == 200
    token1 = r1.json()["access_token"]

    r2 = client.post(
        "/api/auth/register",
        json={
            "full_name": "Second User",
            "email": "second.profile@example.com",
            "password": "testpassword123",
        },
    )
    assert r2.status_code == 200

    # Duplicate email returns 409 Conflict
    dup = client.put(
        "/api/users/profile",
        json={"full_name": "First Updated", "email": "second.profile@example.com"},
        headers={"Authorization": f"Bearer {token1}"},
    )
    assert dup.status_code == 409

    # Protected fields (role, status, is_active) cannot be escalated via profile update
    ok = client.put(
        "/api/users/profile",
        json={
            "full_name": "First Updated",
            "role": "admin",
            "status": "suspended",
            "is_active": False,
        },
        headers={"Authorization": f"Bearer {token1}"},
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["full_name"] == "First Updated"
    assert body["role"] == "customer"
    assert body["status"] == "active"
    assert body["is_active"] is True

