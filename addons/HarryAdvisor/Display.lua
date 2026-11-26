local _, ns = ...
local _, class = UnitClass("player")
if class ~= "WARLOCK" then return end

local box = CreateFrame("Frame", "HarryAdvisorFrame", UIParent)
box:SetSize(390, 70)
box:SetPoint("CENTER", UIParent, "CENTER", 0, -155)
box:SetClampedToScreen(true)
local bg = box:CreateTexture(nil, "BACKGROUND")
bg:SetAllPoints()
bg:SetColorTexture(0.04, 0.025, 0.07, 0.85)
local icon = box:CreateTexture(nil, "ARTWORK")
icon:SetSize(44, 44)
icon:SetPoint("LEFT", 8, 0)
local function line(font, y)
    local f = box:CreateFontString(nil, "OVERLAY", font)
    f:SetPoint("TOPLEFT", 60, y)
    f:SetJustifyH("LEFT")
    return f
end
local title = line("GameFontNormalLarge", -6)
local why = line("GameFontHighlightSmall", -30)
local numbers = line("GameFontDisableSmall", -49)
local learned, samples, auraRank = {}, {}, {}
local function plain(v)
    if issecretvalue and issecretvalue(v) then return nil end
    return v
end
local function num(v)
    v = plain(v)
    if type(v) == "number" then return v end
end
local function scan()
    wipe(learned)
    for key, ranks in pairs(ns.ranks) do
        for i = #ranks, 1, -1 do
            local id = ranks[i]
            if C_SpellBook.IsSpellKnown(id) then learned[key] = id; break end
        end
    end
end
for _, k in ipairs({"Immolate", "Corruption"}) do
    for _, id in ipairs(ns.ranks[k]) do auraRank[id] = k end
end

local function auras(now)
    local flame, corruption = 0, false
    for i = 1, 40 do
        local a = C_UnitAuras.GetAuraDataByIndex("target", i, "HARMFUL|PLAYER")
        if not a then break end
        local id = num(a.spellId)
        if not id then return nil end
        if auraRank[id] == "Immolate" then
            local expiry = num(a.expirationTime)
            if not expiry then return nil end
            flame = math.max(0, expiry - now)
        elseif auraRank[id] == "Corruption" then corruption = true end
    end
    return flame, corruption
end

local function cooldownEnd(id)
    local cd = C_Spell.GetSpellCooldown(id)
    if not cd then return nil end
    local t, d = num(cd.startTime), num(cd.duration)
    if not t or not d or plain(cd.isEnabled) == false then return nil end
    return t + d
end
local function manaCost(id)
    local costs = C_Spell.GetSpellPowerCost(id)
    if not costs then return nil end
    for _, entry in ipairs(costs) do
        local kind = num(entry.type)
        if kind == nil then return nil end
        if kind == 0 then return num(entry.cost) end
    end
    return 0
end
local lastHP, lastDamage = nil, -math.huge
local function snapshot(now)
    local hp, mh = num(UnitHealth("player")), num(UnitHealthMax("player"))
    local mp, mm = num(UnitPower("player", 0)), num(UnitPowerMax("player", 0))
    local h, max = num(UnitHealth("target")), num(UnitHealthMax("target"))
    if not hp or not mh or mh <= 0 or not mp or not mm or mm <= 0 or not h or not max or max <= 0 then return end
    if lastHP and hp < lastHP then lastDamage = now end
    lastHP = hp
    local fire, corrupted = auras(now)
    if not fire then return end
    local gcd = cooldownEnd(61304) or 0
    local level = UnitLevel("player")
    local move = num(GetUnitSpeed("player"))
    if not move then return end
    local s = {spells = {}, mana = mp, maxMana = mm, health = hp, maxHealth = mh,
        targetHP = h, absoluteHP = max > 100, targetPercent = 100*h/max,
        ttd = ns.lifetime(samples, now, h), moving = move > 0,
        attacked = UnitIsUnit("targettarget","player") or UnitIsPlayer("target") or now-lastDamage < 4,
        immolate = fire, corrupted = corrupted}
    local ranged = plain(GetInventoryItemID("player", 18))
    if ranged then
        local _, _, _, _, _, classID, subID = C_Item.GetItemInfoInstant(ranged)
        s.wand = classID == 2 and subID == 19 and not s.moving
        if s.wand and C_Spell.IsSpellInRange(5019,"target") == false then s.wand = false end
        if s.wand and UnitRangedDamage then
            local _, low = UnitRangedDamage("player")
            s.wandHit = num(low)
        end
    end
    for k, id in pairs(learned) do
        local info, cost = C_Spell.GetSpellInfo(id), manaCost(id)
        if info and cost then
            local cast = num(info.castTime)
            local cd = cooldownEnd(id)
            local usable = plain(C_Spell.IsSpellUsable(id))
            local inRange = k == "LifeTap" or plain(C_Spell.IsSpellInRange(id,"target")) ~= false
            if cast and cd then
                local cooldownReady = cd <= math.max(now+0.1,gcd+0.03)
                if k=="Shadowburn" and C_Item.GetItemCount and (num(C_Item.GetItemCount(6265)) or 0)<1 then usable=false end
                local a = {id=id,name=info.name,texture=info.iconID,cost=cost,cast=cast/1000,
                    cooldownReady=cooldownReady,instant=cast==0 and k~="DrainLife",ready=usable and inRange and cooldownReady}
                local d = ns.direct[id]
                if d and GetSpellBonusDamage then
                    local school = (k == "Incinerate" or k == "Conflagrate") and 3 or 6
                    local sp = num(GetSpellBonusDamage(school))
                    if sp then
                        a.hit = (d[1] + d[2]*math.max(0,math.min(level,d[4]>0 and d[4] or level)-d[3]) + sp*d[5])
                        if k=="Incinerate" and fire > a.cast then a.hit = a.hit*1.25 end
                    end
                end
                s.spells[k]=a
            end
        end
    end
    if learned.LifeTap and UnitStat then
        local _, spi = UnitStat("player",5)
        spi = num(spi)
        local bases = {20,65,130,210,300,420}
        for i,id in ipairs(ns.ranks.LifeTap) do
            if id==learned.LifeTap and spi then
                local payment = bases[i]+math.max(0,math.min(10,level-(6+10*(i-1))))+spi
                s.tapSafe = hp-payment >= mh*0.65 and mm-mp >= payment
            end
        end
    end
    return s
end

local function show(name, reason, image, footer)
    title:SetText(name)
    why:SetText(reason)
    numbers:SetText(footer or "")
    icon:SetTexture(image or 134400)
    box:Show()
end
local function update()
    if not UnitExists("target") or not UnitCanAttack("player","target") or UnitIsDeadOrGhost("target")
       or UnitIsDeadOrGhost("player") then box:Hide(); return end
    local s = snapshot(GetTime())
    if not s then show("Нет данных", "Клиент ограничил боевые показатели"); return end
    local footer = ("Мана %d/%d   ·   Цель %d%%"):format(s.mana,s.maxMana,s.targetPercent)
    if s.ttd and s.ttd < 60 then footer=footer..("   ·   ещё ~%.1f с"):format(s.ttd) end
    local casting, _, image = UnitCastingInfo("player")
    if not casting then casting, _, image = UnitChannelInfo("player") end
    if casting then show(casting,"Идёт применение",image,footer); return end
    local k, reason = ns.choose(s)
    local a=s.spells[k]
    if a then show(a.name,reason,a.texture,footer..("   ·   цена %d"):format(a.cost))
    elseif k=="wand" then show("Выстрел жезлом",reason,GetInventoryItemTexture("player",18),footer)
    else show("Подожди",reason,nil,footer) end
end
local driver=CreateFrame("Frame")
for _,event in ipairs({"PLAYER_LOGIN","PLAYER_ENTERING_WORLD","SPELLS_CHANGED","PLAYER_TARGET_CHANGED"}) do driver:RegisterEvent(event) end
driver:SetScript("OnEvent",function(_,event)
    if event=="PLAYER_TARGET_CHANGED" then wipe(samples) else scan() end
end)
local elapsed=0
driver:SetScript("OnUpdate",function(_,dt)
    elapsed=elapsed+dt
    if elapsed<0.20 then return end
    elapsed=0
    local ok=pcall(update)
    if not ok then show("Нет данных", "Боевые данные или функция клиента недоступны") end
end)
box:Hide()
