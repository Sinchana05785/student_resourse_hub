
pipeline {
    agent any

    stages {

        stage('Checkout') {
            steps {
                echo 'Connected to GitHub successfully'
            }
        }

        stage('Install Backend Dependencies') {
            steps {
                dir('server') {
                    bat 'set MONGOMS_DISABLE_POSTINSTALL=1 && npm install'
                }
            }
        }

        stage('Install Frontend Dependencies') {
            steps {
                dir('client') {
                    bat 'npm install'
                }
            }
        }

        stage('Test Backend') {
            steps {
                dir('server') {
                    bat 'npm test'
                }
            }
        }

        stage('Build Frontend') {
            steps {
                bat 'npm run build:client'
            }
        }

        stage('SonarQube Code Analysis') {
            steps {
                withSonarQubeEnv('SonarQube') {
                    script {
                        def scannerHome = tool 'SonarScanner'
                        bat "\"${scannerHome}\\bin\\sonar-scanner.bat\""
                    }
                }
            }
        }

        stage('Pipeline Success') {
            steps {
                echo 'Study Resource Sharing Hub CI Pipeline Completed!'
            }
        }
    }

    post {
        success {
            echo 'BUILD SUCCESSFUL!'
        }

        failure {
            echo 'BUILD FAILED! Check console output.'
        }
    }
}
