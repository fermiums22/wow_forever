local driver = CreateFrame("Frame")
local views, owners, players, byUnit = {}, {}, {}, {}
local alert = UIParent:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
alert:SetPoint("BOTTOM", UIParent, "CENTER", 0, -112)

local function known(value)
    if issecretvalue and issecretvalue(value) then return nil end
    return value
end

-- Use Blizzard's actual health bar so targeting, cast bars and clicks stay native.
local function createView(plate, health)
    local frame = CreateFrame("Frame", nil, plate)
    frame:EnableMouse(false)
    frame:SetAllPoints(health)
    frame:SetFrameLevel(health:GetFrameLevel()+2)
    local badge = frame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
    badge:SetPoint("LEFT", frame, "RIGHT", 3, 0)
    local warning = frame:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
    warning:SetPoint("TOP", frame, "BOTTOM", 0, -1)
    warning:SetTextColor(1, .32, .14)
    local icon = frame:CreateTexture(nil, "ARTWORK")
    icon:SetSize(16, 16)
    icon:SetPoint("RIGHT", frame, "LEFT", -2, 0)
    return {frame=frame, badge=badge, warning=warning, icon=icon}
end

local function release(v)
    if v.container then
        local c = v.container
        c:ClearAllPoints()
        for _, point in ipairs(v.points) do c:SetPoint(unpack(point)) end
        c:SetHeight(v.height)
        v.health:SetStatusBarColor(unpack(v.color))
        v.container = nil
    end
    v.frame:Hide()
end

local function sizeHealth(v, container, health, cast, player)
    if not v.container then
        v.container, v.health = container, health
        v.height, v.color, v.points = container:GetHeight(), {health:GetStatusBarColor()}, {}
        for i = 1, container:GetNumPoints() do v.points[i] = {container:GetPoint(i)} end
        v.spacing = 0
        for _, point in ipairs(v.points) do
            if point[1] == "BOTTOMLEFT" then v.spacing = point[5] or 0 end
        end
    end
    local width, height = player and 142 or 82, player and 18 or 9
    if math.abs(container:GetWidth()-width) > .5 or container:GetHeight() ~= height then
        container:ClearAllPoints()
        container:SetPoint("BOTTOM", cast, "TOP", 0, v.spacing)
        container:SetSize(width, height)
    end
end

local function classify(unit)
    if not known(UnitCanAttack("player", unit)) or known(UnitIsDeadOrGhost(unit)) then return end
    if known(UnitIsPlayer(unit)) then return "player" end
    local guid = known(UnitGUID(unit))
    if guid and guid:match("^Pet%-") then return "pet", guid end
end

local function petOwner(unit, guid)
    if not owners[guid] and UnitIsOwnerOrControllerOfUnit then
        for _, u in ipairs(players) do
            if known(UnitIsOwnerOrControllerOfUnit(u, unit)) then
                local _, class = UnitClass(u)
                owners[guid] = {name=known(GetUnitName(u, true)), class=known(class)}
                break
            end
        end
    end
    return owners[guid]
end

local blocks = {
    [642]="Щит", [1020]="Щит", [11958]="Глыба", [45438]="Глыба", [19574]="Гнев пета"
}
local function coilWarning(unit, kind)
    for i = 1, 40 do
        local aura = C_UnitAuras.GetAuraDataByIndex(unit, i, "HELPFUL")
        if not aura then break end
        local id = known(aura.spellId)
        if blocks[id] and (id ~= 19574 or kind == "pet") then
            return "КОЙЛ ×  " .. blocks[id]
        end
    end
    return ""
end

local function caller()
    local raid = IsInRaid()
    local leader
    for i = 1, GetNumGroupMembers() do
        local u = raid and ("raid" .. i) or (i == 1 and "player" or ("party" .. (i-1)))
        if GetPartyAssignment and GetPartyAssignment("MAINASSIST", u) then return u end
        if UnitIsGroupLeader(u) then leader = u end
    end
    return leader
end

local function draw(plate, unit, kind, owner, assist)
    local uf = plate.UnitFrame
    local container = uf and uf.HealthBarsContainer
    local native = container and container.healthBar
    if not native or not uf.CastBarsContainer then return end
    local v = views[plate]
    if not v then v = createView(plate, native); views[plate] = v end
    local player = kind == "player"
    sizeHealth(v, container, native, uf.CastBarsContainer, player)
    local _, class = UnitClass(unit)
    class = player and known(class) or (owner and owner.class)
    local color = class and RAID_CLASS_COLORS[class]
    if color then native:SetStatusBarColor(color.r, color.g, color.b)
    else native:SetStatusBarColor(.62, .62, .62) end
    local health, max = known(UnitHealth(unit)), known(UnitHealthMax(unit))
    local value = health and max and max > 0 and math.floor(100*health/max+.5)
    local coords = player and class and CLASS_ICON_TCOORDS and CLASS_ICON_TCOORDS[class]
    if coords then
        v.icon:SetTexture("Interface\\GLUES\\CHARACTERCREATE\\UI-CHARACTERCREATE-CLASSES")
        v.icon:SetTexCoord(unpack(coords))
    else
        v.icon:SetTexture(player and 134400 or 132599)
        v.icon:SetTexCoord(0,1,0,1)
    end
    local team = assist and known(UnitIsUnit(unit, assist.."target"))
    local info = team and "|cffffd24a▶ АССИСТ|r " or ""
    if value then
        local pct = value .. "% "
        info = info .. (value <= 25 and "|cffff6040▼ " .. pct .. "|r" or pct)
    end
    if not player then info = info .. "Пет · " .. (owner and owner.name or "?") end
    v.badge:SetText(info)
    v.warning:SetText(coilWarning(unit, kind))
    v.frame:Show()
end

local function refresh()
    local plates = C_NamePlate.GetNamePlates()
    wipe(players)
    for _, p in ipairs(plates) do
        local u = p.namePlateUnitToken or p.unitToken
        if u and classify(u) == "player" then players[#players+1] = u end
    end
    local lines, assist = {}, caller()
    for _, p in ipairs(plates) do
        local u = p.namePlateUnitToken or p.unitToken
        local kind, guid
        if u then kind, guid = classify(u) end
        if kind then
            byUnit[u] = p
            local owner = guid and petOwner(u, guid)
            draw(p, u, kind, owner, assist)
            if guid and known(UnitIsUnit(u.."target", "player")) then
                lines[#lines+1] = (known(UnitName(u)) or "Питомец") .. " — " .. (owner and owner.name or "?")
            end
        elseif views[p] then release(views[p]) end
    end
    table.sort(lines)
    alert:SetText(#lines > 0 and "На тебе: "..table.concat(lines, "\n") or "")
end

driver:RegisterEvent("NAME_PLATE_UNIT_REMOVED")
driver:RegisterEvent("PLAYER_ENTERING_WORLD")
driver:SetScript("OnEvent", function(_, event, unit)
    if event == "PLAYER_ENTERING_WORLD" then
        wipe(owners)
        wipe(byUnit)
        for _, v in pairs(views) do release(v) end
        alert:SetText("")
    else
        local p = byUnit[unit]
        byUnit[unit] = nil
        if p and views[p] then release(views[p]) end
    end
end)
local elapsed = 0
driver:SetScript("OnUpdate", function(_, dt)
    elapsed = elapsed + dt
    if elapsed < .20 then return end
    elapsed = 0
    refresh()
end)

SLASH_GUILDPLATES1, SLASH_GUILDPLATES2 = "/guildplates", "/harrypvp"
SlashCmdList.GUILDPLATES = function()
    if InCombatLockdown() then print("Guild Plates: введи команду после боя."); return end
    C_CVar.SetCVar("nameplateShowEnemies", "1")
    C_CVar.SetCVar("nameplateShowEnemyPets", "1")
    print("Guild Plates: включены индикаторы врагов и питомцев.")
end
