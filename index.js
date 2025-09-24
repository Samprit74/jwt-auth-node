const express = require('express')
const Datastore = require('nedb-promises')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { authenticator } = require('otplib')
const qrcode = require('qrcode')
const crypto = require('crypto')
const NodeCache = require('node-cache')
const fs = require('fs')
const config = require('./config')
const app = express()
app.use(express.json())
const port = 8000


const cache = new NodeCache()
// ✅ Ensure DB file exists + autoload always from file
if (!fs.existsSync('Users.db')) {
    fs.writeFileSync('Users.db', '')
}

const users = Datastore.create({
    filename: 'Users.db',
    autoload: true
})
const userInvalidTokens = Datastore.create({
    filename: 'userInvalidTokens.db',
    autoload: true
})
const userRefreshTokens = Datastore.create({
    filename: 'userRefreshTokens.db',
    autoload: true
})

app.get('/', (req, res) => {
    res.send("Rest APi Authintication and Autherization")
})

app.post('/api/auth/register', async (req, res) => {
    try {
        const { name, email, password, role } = req.body
        if (!name || !email || !password) {
            return res.status(422).json({ message: 'please fill all fields(name, email, password)' })
        }

        if (await users.findOne({ email })) {
            return res.status(409)
                .json({ message: "email aleady existe" })
        }
        const hashedpassword = await bcrypt.hash(password, 10)
        const newUser = await users.insert({
            name,
            email,
            role: role ?? 'member',
            password: hashedpassword,
            '2faEnable': false,
            '2faSecret': null
        })
        await users.loadDatabase()
        return res.status(201)
            .json({
                message: 'user registered successfully',
                id: newUser._id
            })

    } catch (error) {
        return res.status(500)
            .json({ message: error.message })
    }
})


app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body
        if (!email || !password) {
            return res.status(422).json({ message: 'please fill all fields(email, password)' })
        }
        const user = await users.findOne({ email })
        if (!user) {
            return res.status(401)
                .json({ message: "invalid credentials" })
        }
        const passwordMatch = await bcrypt.compare(password, user.password)
        if (!passwordMatch) {
            return res.status(401)
                .json({ message: "invalid credentials" })
        }

        if (user['2faEnable']) {
            const tempToken = crypto.randomUUID()
            cache.set(config.cacheTemporaryTokenPrefix + tempToken, user._id, config.cacheTemporaryTokenExpiresInSeconds)
            return res.status(200).json({ tempToken, expiresInSeconds: config.cacheTemporaryTokenExpiresInSeconds })
        } else {
            const accesstoken = jwt.sign({ userId: user._id },
                config.accesstoken,
                { subject: 'accessAPI', expiresIn: config.accesstokenExpiresIn }
            )

            const refreshToken = jwt.sign({ userId: user._id }, config.refreshtoken, { subject: 'refreshApi', expiresIn: config.refreshtokenExpiresIn })

            await userRefreshTokens.insert({
                refreshToken,
                userId: user._id
            })
            return res.status(200)
                .json({
                    id: user._id,
                    name: user.name,
                    email: user.email,
                    accesstoken,
                    refreshToken
                })
        }


    } catch (error) {
        return res.status(500)
            .json({ message: error.message })
    }
})

app.post('/api/auth/login/2fa', async (req, res) => {
    try {
        const { temptoken, totp } = req.body
        if (!temptoken || !totp) {
            return res.status(422).json({ message: 'pleaese fill alll fields @(totp and temptoken)' })
        }
        const userId = cache.get(config.cacheTemporaryTokenPrefix + temptokenif)
        if (!userId) {
            return res.status(401).json({ message: 'the provided temp token is incorrect or expired' })
        }
        const user = await users.findOne({ _id: userId })
        const verefied = authenticator.check(totp, user['2faSecret'])
        if (!verefied) {
            return res.status(401).json({ message: 'the provided TOTP is  incorrect or expired' })
        }
        const accesstoken = jwt.sign({ userId: user._id },
            config.accesstoken,
            { subject: 'accessAPI', expiresIn: config.accesstokenExpiresIn }
        )

        const refreshToken = jwt.sign({ userId: user._id }, config.refreshtoken, { subject: 'refreshApi', expiresIn: config.refreshtokenExpiresIn })

        await userRefreshTokens.insert({
            refreshToken,
            userId: user._id
        })
        return res.status(200)
            .json({
                id: user._id,
                name: user.name,
                email: user.email,
                accesstoken,
                refreshToken
            })

    } catch (error) {
        return res.status(500)
            .json({ message: error.message })
    }
})

app.post('/api/auth/refresh-token', async (req, res) => {
    try {
        const { refreshToken } = req.body
        if (!refreshToken) {
            return res.status(401).json({ message: "refresh token unvaid" })
        }
        const decodedRefreshToken = jwt.verify(refreshToken, config.refreshtoken)

        const userRefreshToken = await userRefreshTokens.findOne({ refreshToken, userId: decodedRefreshToken.userId })

        if (!userRefreshToken) {
            return res.status(401).json({ message: 'Refresh token invalid ' })
        }

        await userRefreshTokens.remove({ _id: userRefreshToken._id })
        await userRefreshTokens.compactDatafile()

        const accesstoken = jwt.sign({ userId: decodedRefreshToken.userId },
            config.accesstoken,
            { subject: 'accessAPI', expiresIn: config.accesstokenExpiresIn }
        )

        const newrefreshToken = jwt.sign({ userId: decodedRefreshToken.userId },
            config.refreshtoken,
            { subject: 'refreshApi', expiresIn: config.refreshtokenExpiresIn })

        await userRefreshTokens.insert({
            refreshToken: newrefreshToken,
            userId: decodedRefreshToken.userId
        })
        return res.status(200)
            .json({
                accesstoken,
                refreshToken: newrefreshToken
            })


    } catch (error) {
        if (error instanceof jwt.TokenExpiredError || error instanceof jwt.JsonWebTokenError) {
            return res.status(401).json({ message: 'Refresh token invalid or expired' })
        }
        return res.status(500)
            .json({ message: error.message })
    }
})

app.get('/api/auth/2fa/generate', ensureAuthenticated, async (req, res) => {
    try {
        const user = await users.findOne({
            _id: req.user.id
        })
        const secret = authenticator.generateSecret()
        const uri = authenticator.keyuri(user.email, 'SampritTech', secret)

        await users.update({ _id: req.user.id },
            { $set: { '2faSecret': secret } })
        await users.compactDatafile()

        const Qrcode = await qrcode.toBuffer(uri, { type: 'image/png', margin: 1 })

        res.setHeader('content-Disposition', 'attachment: filename=qrcode.png')
        return res.status(200).type('image/png').send(Qrcode)

    } catch (error) {
        return res.status(500)
            .json({ message: error.message })
    }
})

app.post('/api/auth/2fa/validate', ensureAuthenticated, async (req, res) => {
    try {
        const { totp } = req.body
        if (!totp) {
            return res.status(422)
                .json({ message: 'TOTP is required' })
        }
        const user = await users.findOne({ _id: req.user.id })
        const verefied = authenticator.check(totp, user['2faSecret'])
        if (!verefied) {
            return res.status(400)
                .json({ message: 'ToTP is not correct or expired' })
        }
        await users.update({ _id: req.user.id }, { $set: { '2faEnable': true } })
        await users.compactDatafile()
        return res.status(200)
            .json({ message: 'TOTP Validated successfully' })


    } catch (error) {
        return res.status(500)
            .json({ message: error.message })
    }
})
app.get('/api/auth/logout', ensureAuthenticated, async (req, res) => {
    try {
        await userRefreshTokens.remove({ userId: req.user.id })
        await userRefreshTokens.compactDatafile()

        await userInvalidTokens.insert({
            accesstoken: req.accesstoken.value,
            userId: req.user.id,
            expirationTime: req.accesstoken.exp
        })
        return res.status(200).json({ message: 'log out succeed accesstoken is binned' })
    } catch (error) {
        return res.status(500)
            .json({ message: error.message })
    }
})

//anyone can access this route
app.get('/api/user/current', ensureAuthenticated, async (req, res) => {
    try {
        const user = await users.findOne({ _id: req.user.id })
        return res.status(200)
            .json({
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role
            })
    } catch (error) {
        return res.status(500)
            .json({ message: error.message })
    }
})
//only admin can access this route
app.get('/api/admin', ensureAuthenticated, authorize(['admin']), (req, res) => {
    return res.status(200)
        .json({ message: "Only admins can access and you are one of our admin" })
})

//only admin and moderator can access this route
app.get('/api/moderator', ensureAuthenticated, authorize(['admin', 'moderator']), (req, res) => {
    return res.status(200)
        .json({ message: "Only admins & moderator  can access this route and you are one of them " })
})

//user middlewears
async function ensureAuthenticated(req, res, next) {
    const accesstoken = req.headers.authorization

    if (!accesstoken) {
        return res.status(401)
            .json({
                message: "Access token not valid"
            })
    }
    if (await userInvalidTokens.findOne({ accesstoken })) {
        return res.status(401)
            .json({ message: 'Access  token invalid', code: 'AccessTokenInvalid' })
    }
    try {
        const decodedAccessToken = jwt.verify(accesstoken, config.accesstoken)
        req.accesstoken = { value: accesstoken, exp: decodedAccessToken.exp }
        req.user = { id: decodedAccessToken.userId }
        next()
    } catch (error) {
        if (error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({ message: 'access token expired', code: 'AccessTokenExpired' })
        } else if (error instanceof jwt.JsonWebTokenError) {
            return res.status(401).json({ message: 'Access  token invalid', code: 'AccessTokenInvalid' })
        } else {
            return res.status(500).json({ message: error.message })
        }
    }
}

function authorize(roles = []) {
    return async function (req, res, next) {
        const user = await users.findOne({ _id: req.user.id })

        if (!user || !roles.includes(user.role)) {
            return res.status(403)
                .json({ message: "Access Denied for role specific reason!!" })
        }
        next()
    }
}





app.listen(port, () => {
    console.log(
        `Server is running on port ${port} `)
})
