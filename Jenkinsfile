
pipeline {
    agent any

    stages {

        stage('Checkout') {
            steps {
                echo 'Successfully connected to GitHub'
            }
        }

        stage('Install Backend Dependencies') {
            steps {
                dir('backend') {
                    bat 'npm install'
                }
            }
        }

        stage('Install Frontend Dependencies') {
            steps {
                dir('frontend') {
                    bat 'npm install'
                }
            }
        }

        stage('Build Frontend') {
            steps {
                dir('frontend') {
                    bat 'npm run build'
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
